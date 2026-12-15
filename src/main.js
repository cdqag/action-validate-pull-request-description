import * as core from '@actions/core'
import * as github from '@actions/github'
import { validate } from './validate.js'

const TITLE = 'Validation Failed'

async function run() {
  const requiredMarker = core.getInput('required-marker')
  const token = core.getInput('github-token')
  const templatePath = core.getInput('template-path')

  const pullRequest = github.context.payload.pull_request
  if (!pullRequest) {
    core.warning("Validation skipped because action hasn't been executed in Pull Request context")
    return
  }

  const { owner, repo } = github.context.repo
  const octokit = github.getOctokit(token)

  let description
  try {
    const { data } = await octokit.rest.pulls.get({ owner, repo, pull_number: pullRequest.number })
    description = data.body ?? ''
  } catch (error) {
    core.debug(`Fetching pull request failed: ${error}`)
    core.error("Couldn't fetch pull request description. Check if given github token has pull-requests:read permission.", { title: TITLE })
    process.exitCode = 1
    return
  }

  let template
  try {
    // Only the default branch is trusted: whatever is there has been reviewed and merged.
    const { data: repository } = await octokit.rest.repos.get({ owner, repo })
    const { data } = await octokit.rest.repos.getContent({
      owner,
      repo,
      path: templatePath,
      ref: repository.default_branch,
      mediaType: { format: 'raw' },
    })
    if (typeof data !== 'string') throw new Error(`${templatePath} is not a file`)
    template = data
  } catch (error) {
    core.debug(`Fetching pull request template failed: ${error}`)
    core.error(
      "Couldn't fetch pull request template. Check if the path is correct, the template exists and given github token has contents:read permission.",
      { title: TITLE },
    )
    process.exitCode = 1
    return
  }

  const errors = validate({ template, description, requiredMarker })
  if (errors.length > 0) {
    errors.forEach((message) => core.error(message, { title: TITLE }))
    core.setFailed(`Pull request description doesn't match the template (${errors.length} problem(s)).`)
    return
  }

  core.info('Pull request description matches the template.')
}

run().catch((error) => core.setFailed(error instanceof Error ? error.message : String(error)))
