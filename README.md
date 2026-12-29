# Sumizuri defaults

The shared issue forms, pull request template and security policy of the Sumizuri repos. GitHub uses them in every repo of the organization that has none of its own.

## Links in issues

`scripts/hide-links.js` hides links that people without write access put in issues and comments. A link becomes `[link hidden: ...]` with its address in Base64, and the issue gets the label `link hidden`. The places that may be linked are listed at the top of the script. To read a hidden address in PowerShell:

```powershell
[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('aHR0cHM6Ly9leGFtcGxlLm9yZw=='))
```

GitHub keeps the text from before the change under **edited** at the top of the issue or comment. To remove that too, open it there, pick the older version and choose **Delete revision from history**. A changed title stays in the list of events.
