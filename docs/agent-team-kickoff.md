# Using the agent team on Callback Crew for handymen

1. Copy the `.claude` folder from here into the root of your Callback Crew project (next to PLAN.md). On a Mac, the folder is hidden: press Cmd+Shift+. in Finder to see it.
2. Open Claude Code in that project and type `/agents` to confirm all six show up.
3. Paste the prompt below.

## Prompt to paste (catch-up pass, project is at Phase 6)

We're at Phase 6, and phases 0 to 5 were built before this agent team existed. Before finishing Phase 6:

1. Use the auditor agent to check phases 0 to 5 against each phase's Check line and the ground rules. Show me its table and fix list, then wait for my OK.
2. After I OK it, hand each fix to the agent the auditor named (designer, copywriter, builder, forms, docs). Do them one phase at a time, oldest first, commit after each, and have the auditor re-check that phase before moving on.
3. Then finish Phase 6 (billing) with the forms agent for the buy buttons and the docs agent for docs/billing.md and the DRAFT agreement. Auditor checks it.
4. Then Phase 7 (deploy kit) the same way. Don't upload anything.

All ground rules from the master prompt still apply: build locally, dry-run only, nothing sent, bought or deployed without my say-so. Stop and show me after each phase.
