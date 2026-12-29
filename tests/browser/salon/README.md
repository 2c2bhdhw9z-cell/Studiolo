# Salon browser checks (agent-browser, port 18111)

Real clicks and keys in three sessions (`os-frontend-6`, `-b`, `-c`) against a server on port 18111.
- `t1.sh` resets the data dir (`/projects/sandbox/ops/data-os-frontend-6`) and runs the main flow: General, Bianca's DM, a second account, new room, join, typing, reply, mention, reaction, edit, delete, DM, 90-message history with Jump to latest, reload, and a third account refused the DM.
- `t2.sh` to `t6.sh` reuse that data: drafts per room, delete confirm, notification and search jumps, day theme, read marks, the same notification twice, Shift+Enter and Markdown, topic, rename, leave, a narrow window and a server restart.

Run `bash tests/browser/salon/t1.sh`, then the others. Screenshots go to `/projects/sandbox/ops/shots/os-frontend-6/`.
