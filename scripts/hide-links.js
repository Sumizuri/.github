// Hides the links people put in issues. Each one becomes [link hidden: ...] with the address in Base64, so nobody can click it and search engines do not find it, while a maintainer can still read what it was.

// Where a link may lead and still be shown: our own places, the files GitHub keeps for an issue, and the manuals bug reports point to. A host counts with everything under it, and an address with a path only counts for that path.
const allowed = [
  "sumizuri.notakari.com",
  "discord.gg/JZaqv5VFj7",
  "github.com/Sumizuri",
  "github.com/not-akari",
  "raw.githubusercontent.com/Sumizuri",
  "github.com/user-attachments",
  "github.com/notifications",
  "user-images.githubusercontent.com",
  "private-user-images.githubusercontent.com",
  // The end of an answer sent by mail, which GitHub writes itself.
  "apps.apple.com/app/apple-store/id1477376905",
  "play.google.com/store/apps/details?id=com.github.android",
  "docs.github.com",
  "developer.android.com",
  "developer.apple.com",
  "kotlinlang.org",
  "stackoverflow.com",
  "example.com",
  "example.org",
  "localhost",
  "127.0.0.1",
];

// A name such as site.com counts without https too. Only these endings do, as a file such as index.js looks the same.
const endings = "com|org|net|io|co|to|me|cc|tv|gg|app|dev|xyz|moe|site|online|info|fun|club|vip|lol|ink|pub|art|pro|live|world|top|ru|su|gd|ws|la|li|pw";
const web = /[a-z][a-z0-9+.-]*:\/\/[^\s<>"'`)\]}|\\]+/;
const bare = new RegExp(`(?<![\\w@./:=%-])(?!(?:com|org|net|io|dev|android|androidx|java|kotlin)\\.)(?:[a-z0-9-]+\\.)+(?:${endings})(?::\\d+)?(?![\\w.-]*\\w)(?:/[^\\s<>"'\`)\\]}|\\\\]*)?`);
const link = new RegExp(`${web.source}|${bare.source}`, "gi");

function isAllowed(address) {
  const plain = address.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  return allowed.some((place) => {
    const start = plain.slice(0, place.length).toLowerCase() === place.toLowerCase();
    return start && !/^[\w.@-]/.test(plain.slice(place.length));
  });
}

const encode = (address) => `[link hidden: ${Buffer.from(address, "utf8").toString("base64")}]`;

// The text with its links hidden. The same text comes back when there was nothing to hide.
function hideLinks(text) {
  const hide = (part) =>
    part.replace(link, (found) => {
      // The end of the sentence is not part of the address.
      const end = /[.,;:!?*_~]+$/.exec(found)?.[0] ?? "";
      const address = found.slice(0, found.length - end.length);
      return isAllowed(address) ? found : encode(address) + end;
    });
  return hide(
    // A link behind words keeps its words, with the hidden address after them.
    text.replace(/!?\[([^\]\n]*)\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^)\n]*["'])?\s*\)/g, (whole, words, address) => {
      const hidden = hide(address);
      if (hidden === address) return whole;
      return words.trim() === "" || words.includes(address) ? hidden : `${words} ${hidden}`;
    }),
  );
}

// People who can write to the repo may post links, and so may bots.
async function isTrusted(github, repo, user) {
  if (!user || user.type === "Bot") return true;
  try {
    const { data } = await github.rest.repos.getCollaboratorPermissionLevel({ ...repo, username: user.login });
    return ["admin", "write"].includes(data.permission);
  } catch {
    return false;
  }
}

async function cleanIssue({ github, core, repo }, issue) {
  const title = hideLinks(issue.title ?? "");
  const body = hideLinks(issue.body ?? "");
  if (title === (issue.title ?? "") && body === (issue.body ?? "")) return false;
  if (await isTrusted(github, repo, issue.user)) return false;
  await github.rest.issues.update({ ...repo, issue_number: issue.number, title, body });
  await github.rest.issues.addLabels({ ...repo, issue_number: issue.number, labels: ["link hidden"] });
  core.info(`Hid links in issue ${issue.number}`);
  return true;
}

async function cleanComment({ github, core, repo }, comment, number) {
  const body = hideLinks(comment.body ?? "");
  if (body === (comment.body ?? "")) return false;
  if (await isTrusted(github, repo, comment.user)) return false;
  await github.rest.issues.updateComment({ ...repo, comment_id: comment.id, body });
  await github.rest.issues.addLabels({ ...repo, issue_number: number, labels: ["link hidden"] });
  core.info(`Hid links in a comment on issue ${number}`);
  return true;
}

// Looks at the issue or comment that was just written. A run by hand goes through every issue and comment there is.
async function run({ github, core, context }) {
  const tools = { github, core, repo: context.repo };
  const { issue, comment } = context.payload;
  // The newest text is read again, so an edit made in the meantime is not lost.
  if (comment) {
    const { data } = await github.rest.issues.getComment({ ...context.repo, comment_id: comment.id });
    return cleanComment(tools, data, issue.number);
  }
  if (issue) {
    const { data } = await github.rest.issues.get({ ...context.repo, issue_number: issue.number });
    return cleanIssue(tools, data);
  }
  const issues = (await github.paginate(github.rest.issues.listForRepo, { ...context.repo, state: "all", per_page: 100 })).filter((one) => !one.pull_request);
  const numbers = new Set(issues.map((one) => one.number));
  let hidden = 0;
  for (const one of issues) if (await cleanIssue(tools, one)) hidden++;
  for (const one of await github.paginate(github.rest.issues.listCommentsForRepo, { ...context.repo, per_page: 100 })) {
    const number = Number(one.issue_url.split("/").at(-1));
    if (numbers.has(number) && (await cleanComment(tools, one, number))) hidden++;
  }
  core.info(`Looked at ${issues.length} issues and hid links in ${hidden} texts`);
}

module.exports = { hideLinks, run };
