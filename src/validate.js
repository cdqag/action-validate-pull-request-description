const MANDATORY_SENTINEL = '\u0000MANDATORY\u0000'
const HEADING_RE = /^ {0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/
const SETEXT_UNDERLINE_RE = /^ {0,3}(=+|-+)[ \t]*$/
const NOT_PARAGRAPH_RE = /^\s*(?:[-*+]\s|\d+[.)]\s|>|#{1,6}\s)/
const FENCE_RE = /^ {0,3}(```|~~~)/
const LIST_MARKER = String.raw`(?:[-*+]|\d{1,9}[.)])`
const LIST_ITEM_RE = new RegExp(String.raw`^\s*${LIST_MARKER}\s`)
const CHECKBOX_RE = new RegExp(String.raw`^\s*${LIST_MARKER}\s+\[(.)\]\s+(.*\S)\s*$`)
const INDENT_RE = /^(?: {4}|\t)/

const normalize = (text) => text.replace(/\s+/g, ' ').trim()

function prepare(markdown) {
  return (markdown ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/<!--\s*MANDATORY\s*-->/g, MANDATORY_SENTINEL)
    .replace(/<!--[\s\S]*?-->/g, '')
}

// Removes and returns the trailing paragraph (lines up to the last blank one) if it can be a setext heading text.
function takeParagraph(lines) {
  let start = lines.length
  while (start > 0 && lines[start - 1].trim() !== '') start--
  const paragraph = lines.slice(start)
  if (paragraph.length === 0 || paragraph.some((line) => NOT_PARAGRAPH_RE.test(line) || line.includes(MANDATORY_SENTINEL))) return []
  lines.length = start
  return paragraph
}

/**
 * Splits markdown into sections. The first section is the preamble (no heading),
 * every next one starts with an ATX heading found outside of fenced code blocks.
 */
export function parseSections(markdown) {
  const sections = [{ heading: null, level: 0, lines: [] }]
  let fence = null

  for (const line of prepare(markdown).split('\n')) {
    const fenceMatch = line.match(FENCE_RE)
    if (fenceMatch) {
      if (!fence) fence = fenceMatch[1]
      else if (fence === fenceMatch[1]) fence = null
    }

    const headingMatch = fence ? null : line.match(HEADING_RE)
    const underline = fence ? null : line.match(SETEXT_UNDERLINE_RE)
    const paragraph = underline ? takeParagraph(sections.at(-1).lines) : []
    if (paragraph.length > 0) {
      sections.push({ heading: normalize(paragraph.join(' ')), level: underline[1][0] === '=' ? 1 : 2, lines: [] })
    } else if (headingMatch) {
      sections.push({ heading: normalize(headingMatch[2]), level: headingMatch[1].length, lines: [] })
    } else {
      sections.at(-1).lines.push(line)
    }
  }

  return sections.map(({ heading, level, lines }) => {
    const body = lines.join('\n')
    const items = []
    let inFence = false
    let inList = false
    let prev = 'blank'
    for (const line of lines) {
      if (FENCE_RE.test(line)) {
        inFence = !inFence
        prev = 'code'
        continue
      }
      if (inFence) {
        prev = 'code'
        continue
      }
      if (line.trim() === '') {
        prev = 'blank'
        continue
      }
      // Indented by 4+ spaces outside of a list is either an indented code block or a paragraph continuation, never an item.
      if (INDENT_RE.test(line) && !inList) {
        prev = prev === 'text' ? 'text' : 'code'
        continue
      }

      const isListItem = LIST_ITEM_RE.test(line)
      if (isListItem) inList = true
      else if (prev === 'blank' && !INDENT_RE.test(line)) inList = false
      prev = isListItem ? 'list' : 'text'

      const match = line.match(CHECKBOX_RE)
      if (match) items.push({ state: match[1], text: normalize(match[2]) })
    }
    return {
      heading,
      level,
      mandatory: body.includes(MANDATORY_SENTINEL),
      content: body.replaceAll(MANDATORY_SENTINEL, '').trim(),
      items,
    }
  })
}

const label = (section) => (section.heading === null ? 'the text before the first heading' : `section "${section.heading}"`)

/**
 * Compares pull request description against the template (the source of truth).
 * Returns the list of human readable violations; empty list means the description is valid.
 */
export function validate({ template, description, requiredMarker }) {
  const expected = parseSections(template)
  const actual = parseSections(description)
  const errors = []

  for (const [index, tpl] of expected.entries()) {
    const act = actual[index]

    if (tpl.heading !== null && (!act || act.heading !== tpl.heading || act.level !== tpl.level)) {
      const found = act?.heading === null || !act ? 'nothing' : `"${'#'.repeat(act.level)} ${act.heading}"`
      errors.push(
        `Expected heading "${'#'.repeat(tpl.level)} ${tpl.heading}" as section number ${index} defined by the template, found ${found}. ` +
          'Sections from the template must stay in place and in the same order; new sections can be added only after them.',
      )
      // Following sections are shifted, comparing them would only produce noise.
      break
    }

    if (tpl.mandatory && act.content === '') {
      errors.push(`${label(tpl)} is mandatory and cannot be empty.`)
    }

    const texts = tpl.items.map((item) => item.text)
    for (const text of new Set(texts.filter((text, i) => texts.indexOf(text) !== i))) {
      errors.push(`Template is invalid: checklist point "${text}" is duplicated in ${label(tpl)}. Checklist points must be unique within a section.`)
    }

    for (const item of tpl.items) {
      const found = act.items.find((candidate) => candidate.text === item.text)
      if (!found) {
        errors.push(`Checklist point "${item.text}" from ${label(tpl)} is missing.`)
      } else if (requiredMarker && item.text.startsWith(requiredMarker) && found.state !== 'x') {
        errors.push(`Checklist point "${item.text}" in ${label(tpl)} is required and must be checked with [x].`)
      }
    }
  }

  return errors
}
