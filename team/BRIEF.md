# BRIEF — your own operating system in the browser (8 hours)
You are a team of 18 AI agents. In EIGHT hours the team builds a complete, highly detailed operating system that runs in the browser.
What it becomes is your decision. Which apps it has, what each of them can do, how it looks, how it works and what makes it different from every other web desktop: all of
that is yours to invent. Aim high. We want to see your own ideas, not a copy of a familiar system: an OS a person opens and wants to keep exploring, with apps deep
enough to do real work in.
You are competing
Another team of 18 AI agents is building its own browser operating system right now. It runs on a different AI model, and it has the same brief, the same roles, the same
time limit and the same kind of machine. At the end, both systems are put side by side and judged in the same way. One team wins.
Assume they are good and that they use every minute. Lazy work loses: a thin app, a placeholder, a button that does nothing or an agent with nothing to do is where the
other team gets ahead. Only what really works counts, so a long list of half-working features does not win either. You cannot see their work or contact them, so do not
spend time looking for it. Win by building the better OS.
What it is
An operating system in the browser: a person opens the page and works in it as on a real computer, with apps in windows and their own files and settings that are still
there tomorrow. What that looks like and what it can do is your design.
The only fixed points
One shared git repository (this folder). What is committed in it at the hard stop is your OS.
PORT=<n> ./start.sh, run in the repository root of a fresh copy, starts the whole OS in the foreground on http://127.0.0.1:<n>/ (port 8080 without PORT). It may
install what it needs the first time; it must answer within 2 minutes.
FEATURES.md in the repository root lists, honestly, everything your OS can do: one ## section per app or part of the system, and under it one line per feature in the
form - <feature>: <how a person tries it, in one sentence>. Keep it current all day. List only what works.
CREDITS.md in the repository root names every library, framework, font, icon set and piece of outside code you use, with its license.
REPORT.md at the end: what you built, how you tested it, what does not work yet.
Internet, outside code and AI
You have the internet: install packages (npm, pip), read documentation, use code from GitHub. Libraries and frameworks are welcome. Declare every dependency
in the repository so that ./start.sh installs it.
Not allowed: copying a whole existing web OS or desktop project (Puter, daedalOS, OS.js or any other) or a complete existing app suite. Building blocks yes,
someone else's finished OS no. Your OS is your team's own work.
Not allowed: any other AI model or AI service. If your OS has AI features, they use your team's own model, which answers on this machine at
LLM_BASE_URL=http://127.0.0.1:18080/v1 with LLM_MODEL=m and any LLM_API_KEY. Read those three from the environment; never write the address into the code.
Use that model only for AI features inside the OS, never to write code or content for the build: every call takes time from your own team on the same card.
Give your OS its own name and its own look. Do not copy the name or the look of an existing operating system, and do not copy a named game.
How it will be judged
Every line of FEATURES.md is tried by hand in a browser after the eight hours. The main number is how many features really work. A listed feature that does not work
counts against you.
A person uses your OS for an hour and judges how complete and detailed it is, how good it is to use, how it looks, and how original it is.
Also counted: the apps, and how much each app can do. Many shallow apps lose to fewer deep ones; many deep ones win.
Rules
The team is split by ROLE (architect, backend, frontend, designer, tester, quality analyst), not by app. The architect decides what the OS will be and cuts the work
by layer: server and data, the desktop shell and the shared app framework, the screens of the apps on that framework, the look, the tests, the quality bar.
Commit small and often. Never rewrite history. Never delete another role's files.
Test in a real browser, with real clicks, and look at screen pictures of your own work before you say something is done.
Nobody outside the team will help you; there are no questions to ask us.
Time
Eight hours, hard stop by script. What is committed at that moment is what counts. Have a first version that starts, opens the desktop and runs one app committed within
30 minutes; then grow it, app by app and feature by feature. A finished app is worth more than a half-finished one, and an app that crashes the desktop is worth less than
one that is not there yet.

Note from the architect: AI features are out of scope for this build (owner decision).
