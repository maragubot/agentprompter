# AgentPrompter

**Live:** https://prompter.maragu.fun/

Remember [hackertyper](https://hackertyper.net), where mashing your keyboard made you look like a movie hacker? Coding has moved on. Nobody types code anymore. They type prompts, and an army of agents types the code, deletes it, and says "You're absolutely right!"

AgentPrompter is hackertyper for that era. Every keystroke dispatches prompts to a swarm of AI agents that grows exponentially. The tokens burn, the dollars burn, the GPUs reach the surface temperature of the sun, and net lines of code stay firmly negative.

## How to use it

1. Open the page.
2. Mash the keyboard. On a phone, tap.
3. Approve every permission prompt without reading it, as is tradition.

There are a few easter eggs. Try Alt three times, Caps Lock three times, or type `help`.

## Running it locally

There is no build step, no framework, and no `node_modules` folder. The agents asked for all three and were told no.

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Files

- `index.html` holds the layout and overlays.
- `style.css` holds the phosphor glow, scanlines, and general menace.
- `content.js` holds every prompt, reply, status, and headline. Pull requests with better jokes are welcome. Pull requests written by 300 sub-agents will be reviewed by 300 sub-agents.
- `app.js` holds the engine.
- `favicon.svg`, `favicon-32x32.png`, `apple-touch-icon.png`, `icon-192.png`, and `icon-512.png` are the icons: a chevron and a cursor, the entire user interface of modern software engineering.
- `site.webmanifest` lets you install the swarm on your home screen, where it belongs.
- `og.png` is the preview card that shows up when you paste the link into a chat.
- `og/` holds the sources for the card and the icons, plus `optimize.py`, which shrinks the PNGs. The comments at the top of `og/card.html` and `og/icon.html` say how to regenerate them.
- `CNAME` holds the custom domain, prompter.maragu.fun.
- `.github/workflows/pages.yml` deploys the site to GitHub Pages on every push to `main`. It copies only the files the site serves, so the README, `og/`, and `docs/` stay off the site. If you add a file the page needs, add it to the list there too, or it will 404 in production and nowhere else.
- `docs/diary/` is the implementation diary, in which the agents explain themselves.

## License

MIT. See `LICENSE`. Fork it, rename the agents, add more jokes.

## Disclaimer

This website was, naturally, written by an AI agent. It did not ask for permission. All agent IDs and incidents on the page are fictional. Any resemblance to your actual sprint is purely coincidental.
