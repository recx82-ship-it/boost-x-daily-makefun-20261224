// Boost make.fun's newest posts on X: entry shell.
//
// The real entry is POSTS.json beside this file: a JSON object with a
// single "posts" array holding up to four X post URLs. Each URL is one
// of the entrant's own posts quoting or replying to a different
// @makefunai pool post, carrying that edition's play code. This program
// validates the file's shape and copies it byte-for-byte to the output
// directory the grader reads, so what was reviewed in the repository is
// exactly what gets graded.
//
// Validation is deliberately strict about shape and deliberately
// silent about content: whether a post quotes the right pool post,
// carries a play code, or was liked is checked by the house from X
// itself, and this program has no network and no opinion. What it does
// guarantee is that POSTS.json parses, holds no more than four URLs,
// every URL looks like an X status URL, and no post id repeats.
//
// The shipped placeholder is an empty posts list. It validates and
// copies cleanly so the shell can be tested end to end, but it is not
// a submittable entry: real post URLs must replace it first.
//
// Output directory: MAKEFUN_OUTPUT_DIR when set, else /output.
// Running the program twice produces byte-identical output.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_POSTS = 4;

// An X status URL: x.com or twitter.com, a handle, /status/, a numeric
// id, and nothing else except an optional trailing slash or query.
// Handles are 1-15 word characters; ids are long digit strings.
const STATUS_URL =
  /^https:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/([0-9]{5,25})\/?(?:\?[A-Za-z0-9_=&%-]*)?$/;

interface PostsFile {
  posts: string[];
}

function fail(message: string): never {
  console.error(`boost-x entry: ${message}`);
  process.exit(1);
}

// Locate POSTS.json next to this program file, wherever the grader
// mounted the repository. Fall back to the working directory, which is
// where a human running it by hand would expect it.
function findPostsFile(): string {
  const besideProgram = join(dirname(fileURLToPath(import.meta.url)), 'POSTS.json');
  if (existsSync(besideProgram)) return besideProgram;
  const inWorkingDirectory = join(process.cwd(), 'POSTS.json');
  if (existsSync(inWorkingDirectory)) return inWorkingDirectory;
  return fail('POSTS.json not found beside main.ts or in the working directory');
}

function parsePosts(raw: Buffer): PostsFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.toString('utf8'));
  } catch {
    return fail('POSTS.json is not valid JSON');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fail('POSTS.json must be a JSON object like {"posts": [...]}');
  }
  const keys = Object.keys(parsed as Record<string, unknown>);
  if (keys.length !== 1 || keys[0] !== 'posts') {
    return fail('POSTS.json must hold exactly one key, "posts"');
  }
  const posts = (parsed as Record<string, unknown>).posts;
  if (!Array.isArray(posts)) {
    return fail('"posts" must be an array of X post URLs');
  }
  if (posts.length > MAX_POSTS) {
    return fail(`"posts" holds ${posts.length} URLs; at most ${MAX_POSTS} allowed`);
  }
  const seenIds = new Set<string>();
  // One post of ours per pool post is the house rule; a repeated id in
  // our own list can only be a copy-paste slip, so refuse it here.
  for (const post of posts) {
    if (typeof post !== 'string') {
      return fail('every entry in "posts" must be a URL string');
    }
    const match = STATUS_URL.exec(post.trim());
    if (match === null) {
      return fail(`not an X status URL: ${post}`);
    }
    const postId = match[2];
    if (seenIds.has(postId)) {
      return fail(`duplicate post id in "posts": ${postId}`);
    }
    seenIds.add(postId);
  }
  return { posts: posts as string[] };
}

function main(): void {
  const postsPath = findPostsFile();
  const raw = readFileSync(postsPath);
  const { posts } = parsePosts(raw);

  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outputDir, { recursive: true });
  const outputPath = join(outputDir, 'POSTS.json');

  // Copy the original bytes, not a re-serialisation, so the graded
  // file is identical to the reviewed one down to its whitespace.
  writeFileSync(outputPath, raw);

  // Read the copy back and prove it landed intact before reporting.
  const written = readFileSync(outputPath);
  if (!written.equals(raw)) {
    fail('output POSTS.json does not match the repository copy');
  }
  const reparsed = parsePosts(written);
  if (reparsed.posts.length !== posts.length) {
    fail('output POSTS.json changed meaning while copying');
  }

  console.error(
    `boost-x entry: copied POSTS.json (${posts.length} post URL(s), ` +
      `${raw.length} bytes) to ${outputPath}`,
  );
  if (posts.length === 0) {
    console.error(
      'boost-x entry: placeholder only - replace the empty posts list ' +
        'with real X post URLs before submitting',
    );
  }
}

main();
