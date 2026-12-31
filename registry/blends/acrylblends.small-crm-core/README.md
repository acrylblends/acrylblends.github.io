# Small CRM (CORE)

**ACRYL CORE**: the app, the framework and its Cordis plugins, with no built-in agent, chat or frame. Your own coding agent (Claude Code, Codex or
another) drives and extends the running app, through the command `.acryl/bin/acryl` or over MCP on the same computer. The full version, with the
frame and its chat, is `acrylblends.small-crm`.

A relationship-first CRM for a small sales team: a four-stage deals pipeline you drag cards across, an inspector that shows a deal's value, owner,
next action and history without opening it, a contacts directory, company profiles, a follow-up queue and a lightweight pipeline report.

An ACRYL Blends blueprint for the **Business** category (`acrylblends.small-crm-core`, category 03 of 100).

![The deals pipeline with the inspector open on VeloCity Group](docs/screenshot.png)

## Who it is for

Founders, freelancers and sales teams of two to ten people who want their deals, the people behind them and the next step on each in one place,
on their own computer, without a CRM subscription.

## Start it

```sh
npm create @acryldev/blends@latest my-crm -- --from acrylblends.small-crm-core --bare
cd my-crm
npm install
npm run dev    # open the address it prints; a saved change restarts the app
npm test       # domain rules and every route
```

## Let your own agent drive it

Start your coding agent in the app's folder while `npm run dev` runs: `AGENTS.md` (and `CLAUDE.md`) tells it how the app is built and how to look at it, click
in it and add a plugin to the running app. An agent that takes MCP servers can use `POST <address>/api/acryl-door/mcp` with the `secret` of `.acryl/door.json` as a
Bearer token; it works on this computer only, in development only, and the secret changes at every start.

The first start shows the seed: Northstar Studio's seven deals across Qualified, Proposal, Negotiation and Won, seven companies, seven contacts
(one without a company), an unassigned deal, a follow-up due today and one overdue. Everything you add is saved as JSON in the app's data home
(`small-crm.json`); delete that file to start from the seed again.

### The CRM's tools

The app offers nine CRM tools to an outside agent through the door, listed in `tools.expose` on the `acryl-door` row of `blend.yaml`:
`companies_list`, `companies_add`, `contacts_list`, `contacts_add`, `deals_list`, `deals_add`, `deals_move`, `followups_list` and `followups_add`.

Each tool calls the `crm` service, so the same rules apply as on the pages: a duplicate company name, an invalid email, an unknown company,
contact or deal id, a missing title or a bad date is refused with the reason. There are no delete tools, and closing a deal as won or lost still
needs the confirmation on the deal page.

Locally, while `npm run dev` runs:

```sh
.acryl/bin/acryl tool list
.acryl/bin/acryl tool call --tool deals_list --args '{"query":"Acme"}'
.acryl/bin/acryl tool call --tool deals_add --args '{"companyId":"company-acme","title":"Spare parts portal","value":8000,"closeDate":"2026-12-01"}'
```

On webboxes.ai, an ACRYL CORE box reaches the same tools through the box's MCP server: `box_app_tools` lists them and `box_app_tool` calls one
with the box id, the tool name and its arguments as an object.

## What it is made of

Every feature is a Cordis plugin in `plugins/<feature>/` with its own row in `blend.yaml`:

| Row | What it does |
|---|---|
| `crm` | The domain: companies, contacts, deals, activities and follow-ups, the pipeline rules (stages, probabilities, won / lost confirmation, totals, the report), saved through a store port. |
| `crm-tools` | The CRM tools the door offers an outside agent: list and find, add, move a deal to a stage and set a follow-up. |
| `crm-shell` | The sidebar and the look every page shares. |
| `pipeline` | The board (`/pipeline`, and `/` goes there), its tabs, search, totals, drag-and-drop, the inspector and the new-deal form. |
| `deals` | One deal (`/deals/:id`): details, owner, close date, contact, next action, activity log, won / lost confirmation. |
| `contacts` | The directory (`/contacts`), contacts without a company, a form and a CSV import. |
| `companies` | Companies (`/companies`) and each profile (`/companies/:id`) with its contacts, deals and activity. |
| `activities` | The follow-up queue (overdue first) and the timeline (`/activities`). |
| `reports` | The pipeline report (`/reports`). |

Switch a page off with `disabled: true` on its row in `blend.yaml` and it leaves the sidebar with its routes.

## Try next with your agent

1. "Add a Lost column to the board that shows lost deals with their reason, collapsed by default."
2. "Send me a reminder on the home page every morning listing the follow-ups that are due today or overdue."
3. "Add a CSV export of the pipeline with company, deal, value, stage, owner and close date."

## Design

`design/spec.md` is the specification and `design/mockup.html` the mockup this app was built to.

Listed on https://acrylblends.github.io/blends and https://acryl.dev/blends.
