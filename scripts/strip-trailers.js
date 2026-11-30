// Rewrites HEAD without tool-injected co-author trailers, preserving the tree.
const { execFileSync } = require('child_process')

const NAME = 'Sandeep Dirishala'
const EMAIL = '19289970+SandeepDirishala@users.noreply.github.com'

const git = (args, options) =>
  execFileSync('git', args, { encoding: 'utf8', ...options })

const message =
  git(['log', '-1', '--format=%B'])
    .split('\n')
    .filter((line) => !/^Co-authored-by:\s*(Cursor|Claude)\b/i.test(line))
    .join('\n')
    .trimEnd() + '\n'

const tree = git(['rev-parse', 'HEAD^{tree}']).trim()

let parents = []
try {
  parents = ['-p', git(['rev-parse', 'HEAD^']).trim()]
} catch {
  // Root commit has no parent.
}

const sha = git(['commit-tree', tree, ...parents, '-F', '-'], {
  input: message,
  env: {
    ...process.env,
    GIT_AUTHOR_NAME: NAME,
    GIT_AUTHOR_EMAIL: EMAIL,
    GIT_COMMITTER_NAME: NAME,
    GIT_COMMITTER_EMAIL: EMAIL,
  },
}).trim()

git(['reset', '--hard', sha])
console.log('rewrote HEAD as', sha)
