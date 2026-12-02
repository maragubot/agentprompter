# Diary: Agent Typer joke website

A parody of hackertyper.com: instead of mashing the keyboard to "write code", every keystroke dispatches prompts to a swarm of AI agents. Plain HTML and JavaScript, geeky hacker aesthetic, published as a GitHub repo under the maragubot account and deployed to GitHub Pages.

## Step 1: Requirements and kickoff

**Author:** main

### Prompt Context

**Verbatim prompt:** Make a joke website like hackertyper.com but instead of writing code when mashing the keyboard, a lot of agents get prompts instead. Make it look geeky and hacker-y. Plain HTML and Javascript, create a github repo under maragubot and deploy to GH Pages. No questions, make it fun and go wild. Let me know when it's live.
**Interpretation:** Build a static single-page site with no build step and no dependencies. Keypresses stream text out at hackertyper speed, but the text is agent prompts being dispatched to a growing fleet of agents, with lots of escalating terminal-style visual chaos. Publish to github.com/maragubot/agentprompter and enable Pages.
**Inferred intent:** A fun, shareable joke about the agentic-coding era, polished enough to post publicly.

### What I did
Initialized the project repo at /Users/maragubot/Developer/agentprompter (it was empty), created the lead worktree, and wrote the requirements for a single builder: a static site (index.html, CSS, JS, no frameworks, no CDN), hackertyper-style keystroke streaming of prompt text, a multi-pane agent swarm that spawns and reports back, escalating counters (agents, tokens, spend, GPU temperature), easter eggs, a mobile fallback, and deployment to GitHub Pages from main.

### Why
The user asked for no questions and maximum fun, so the lead fixed the scope directly. One builder suffices because the site is small and tightly coupled.

### What worked
Nothing to report yet; the build has not started.

### What didn't work
Committing via a chained shell command (`mkdir ... && cat > ... && git add -A && git commit ...`) was refused by the harness: "this command is too complex to verify that it stays inside the worktree." Git commands must run as plain, separate commands in the worktree.

### What I learned
The project directory had no git history, so the repo was initialized with a single commit before the worktree could be created.

### What was tricky
Nothing beyond the harness refusal above.

### What warrants review
The builder's step should cover how the live site was verified (a browser check of the Pages URL).

### Future work
None yet.
