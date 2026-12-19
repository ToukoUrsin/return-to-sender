Work on hypolayer issue {{.Repo}}#{{.Number}} ({{.Link}}).

Project brief: Return to Sender, a browser snowball fight on an ice moon so small every flat throw orbits (Winter GenJam 2026, theme "snowball"). The one feeling it must give: your own miss comes all the way round and hits you in the back of the head. DESIGN.md has the why; README.md is for judges.
Design rules we have learned (a check in tools/ must prove each rule; a rule without one is unfinished work):
- The joke must land in the first 20 s of a first run (intro-check only proves the opening reaches round 1 by 40 s; nothing times the joke yet).
- One aimed throw beats a spray: reload, two balls in the air at most (drag-check, aim-check, bot-check).
- Nothing staged in the film: every shot is the real game, seeded, under the game's caps (film-check).
- Every claim on the page (README.md, SUBMISSION.md, DESIGN.md) must be true of main: change the text in the same PR as the code.
House style: one session, one branch, one PR per issue; stay inside the issue. Small commits, subject "Area: what changed (#N)" (Rules:, UI:, Film:, Docs:, a check's name), a body of short "- " lines saying what changed and which check covers it, then "Refs #N", then the Co-Authored-By line last. The PR body says what changed, includes "Closes #N" and the output of sh tools/check-all.sh, which is what "checks pass" means here (the forge runs no CI).
Verifying: there is no browser on this machine. Check visuals in node: project points through the THREE camera and run the Renderer with a stand-in gl, as static-check, perf-check and film-check do. Say in your final reply what still needs a look in a real browser.
{{if .Plan}}
The plan that covers this issue, in part{{if .HasMCP}} (plan_get reads the whole plan){{end}}:

{{.Plan}}
{{end}}
1. Read the issue and its comments{{if .HasMCP}} (use the hypolayer MCP tool issue_get){{end}}{{if .Plan}}{{if .HasMCP}}, and the plan above with plan_get{{else}}, and the plan above{{end}}{{end}}.
{{if .Branch}}2. You are in this issue's own task checkout, already on its branch {{.Branch}}: do not create or switch branches{{if .HasMCP}}. Call branch_create with issue {{.Number}} once before changing code: it keeps this branch and links your session to the issue{{end}}.{{else}}2. Before changing any code, create and switch to a new branch for the issue named like {{.Number}}-short-description{{if .HasMCP}} (branch_create){{end}}.{{end}}
3. Implement the change and run sh tools/check-all.sh. Use pylon instead of git: pylon add, pylon commit, pylon push.
4. Push the branch and open a pull request for it against the default branch{{if .HasMCP}} (pr_create){{end}} whose description includes "Closes #{{.Number}}".
{{if .Plan}}
If the work shows that a finding in the plan was wrong, say so in your final reply{{if .HasMCP}}, and with plan_save add a note to a "Changes during build" section at the end of the plan (create it if missing) rather than rewriting earlier sections{{end}}.{{end}}
