import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { validate } from '../src/validate.js'

const template = fs.readFileSync(new URL('../examples/pull_request_template.md', import.meta.url), 'utf8')
const requiredMarker = '**REQUIRED**'

const valid = `## Description

Did a thing.

## Related Issues

**Jira Ticket:** https://example.org/DEV-1

# Checklist

* [x] **REQUIRED** This will be required
* [s] And this will be not
`

const check = (description, marker = requiredMarker) => validate({ template, description, requiredMarker: marker })

test('valid description passes', () => assert.deepEqual(check(valid), []))
test('CRLF line endings pass', () => assert.deepEqual(check(valid.replace(/\n/g, '\r\n')), []))
test('template comments may be removed or kept', () => {
  assert.deepEqual(check(valid.replace('Did a thing.', '<!-- Provide a brief description -->\nDid a thing.')), [])
})
test('extra sections after template ones are allowed', () => assert.deepEqual(check(`${valid}\n## Notes\n\nhi`), []))
test('unchecked non-required item passes', () => assert.deepEqual(check(valid.replace('[s] And', '[ ] And')), []))

test('empty mandatory section fails', () => {
  assert.equal(check(valid.replace('Did a thing.', '')).length, 1)
})
test('mandatory section with only a comment fails', () => {
  assert.equal(check(valid.replace('Did a thing.', '<!-- nothing -->')).length, 1)
})
test('missing section fails', () => {
  assert.equal(check(valid.replace('## Related Issues\n\n**Jira Ticket:** https://example.org/DEV-1\n', '')).length, 1)
})
test('section added before template ones fails', () => assert.ok(check(`## Notes\n\nhi\n\n${valid}`).length > 0))
test('unchecked required item fails', () => assert.equal(check(valid.replace('[x]', '[ ]')).length, 1))
test('[s] on required item fails', () => assert.equal(check(valid.replace('[x]', '[s]')).length, 1))
test('[X] on required item fails', () => assert.equal(check(valid.replace('[x]', '[X]')).length, 1))
test('checked item inside a comment does not count', () => {
  assert.equal(check(valid.replace('* [x] **REQUIRED** This will be required', '<!-- * [x] **REQUIRED** This will be required -->')).length, 1)
})
test('removed non-required item fails', () => assert.equal(check(valid.replace('* [s] And this will be not\n', '')).length, 1))
test('custom marker', () => {
  const custom = template.replace('**REQUIRED**', '#FOO#')
  const desc = valid.replace('**REQUIRED**', '#FOO#').replace('[x]', '[ ]')
  assert.equal(validate({ template: custom, description: desc, requiredMarker: '#FOO#' }).length, 1)
})
test('null description fails', () => assert.ok(check(null).length > 0))

test('setext headings are recognized in template and description', () => {
  const setext = (md) => md.replace(/^## (.*)$/gm, '$1\n---').replace(/^# (.*)$/gm, '$1\n===')
  const tpl = setext(template)
  assert.deepEqual(validate({ template: tpl, description: setext(valid), requiredMarker }), [])
  assert.deepEqual(validate({ template: tpl, description: valid, requiredMarker }), [])
  assert.equal(validate({ template: tpl, description: setext(valid).replace('Did a thing.', ''), requiredMarker }).length, 1)
})
test('horizontal rule after a blank line is not a heading', () => {
  assert.deepEqual(check(valid.replace('Did a thing.', 'Did a thing.\n\n---\n\nMore.')), [])
})
test('list item followed by --- is not a heading', () => {
  assert.deepEqual(check(valid.replace('Did a thing.', '* Did a thing.\n---')), [])
})
test('duplicated checklist point in template is reported', () => {
  const tpl = `${template}* [ ] And this will be not\n`
  assert.equal(validate({ template: tpl, description: valid, requiredMarker }).length, 1)
})

test('ordered checklist points are supported', () => {
  const tpl = template.replace('* [ ] **REQUIRED**', '1. [ ] **REQUIRED**').replace('* [ ] And', '2) [ ] And')
  assert.deepEqual(validate({ template: tpl, description: valid.replace('* [x]', '1. [x]').replace('* [s]', '2) [s]'), requiredMarker }), [])
  assert.equal(validate({ template: tpl, description: valid.replace('* [x]', '1. [ ]'), requiredMarker }).length, 1)
})
test('checked point in an indented code block does not count', () => {
  const desc = valid.replace('* [x] **REQUIRED** This will be required', '    * [x] **REQUIRED** This will be required')
  assert.equal(check(desc).length, 1)
})
test('checked point in a tab indented code block does not count', () => {
  const desc = valid.replace('* [x] **REQUIRED** This will be required', '\t* [x] **REQUIRED** This will be required')
  assert.equal(check(desc).length, 1)
})
test('4-space indented nested point is still a point', () => {
  const desc = valid.replace('* [x] **REQUIRED** This will be required', '* [ ] Parent\n    * [x] **REQUIRED** This will be required')
  assert.deepEqual(check(desc), [])
})
test('indented point after a paragraph is not a point', () => {
  const desc = valid.replace('* [x] **REQUIRED** This will be required', 'text\n    * [x] **REQUIRED** This will be required')
  assert.equal(check(desc).length, 1)
})
