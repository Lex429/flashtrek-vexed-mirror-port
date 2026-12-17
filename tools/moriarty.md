# Headless freight benchmark

Run on Linux from the repository root with Node 20+ (tested on Node 24), Bash and GNU nice. No packages, browser, API key or network needed after checkout. Only run trusted game code. Each worker loads the game scripts and local data as Node code.

```bash
bash tools/moriarty-bench.sh
```

Default is 100 episodes on six workers. The script prints a fresh temporary directory for raw JSON. Copy the results elsewhere to keep them across restarts. To compare throughput on the same seeds with different CPU loads, run the following. This runs 100 episodes per setting.

```bash
bash tools/moriarty-bench.sh 1 4 6 8
```

Use GAMES=12 and LEGS=1 before the command for a shorter test. For a single persistent report use a new file name and run the Node entry point directly.

```bash
node tools/moriarty.cjs 100 6 3 > home-results.json
```

Arguments are episode count, workers, maximum deliveries. Progress goes to standard error. The report includes CPU name, Node version, elapsed time, actions by seed, early stops, and effective throughput. Elapsed time includes parallel worker startup and teardown. Per-episode timings exclude worker startup. A batch exits with an error on failed game actions, unmatched freight payment, outstanding contracts after delivery, negative fuel or missing seeds.

## Scope

Each worker uses the production startup worker with local assets and display stubs. It generates one shared economic starting snapshot per worker, cloned for each captain. The six starts cycle through Non-Aligned, Earth, Klingon, Ferengi, Romulan and Vulcan. Captain initialization uses faction start data and a minimal state, skipping the opening and full player setup. The agent ranks the contract board by approximate payment less permit cost per distance with seeded variation. It tries the first affordable, navigable offer, buys any necessary paperwork, loads freight, invokes the travel planner and economic calendar, skips approach and docking, and delivers. It stops at the delivery limit or if it cannot find a usable offer. No refueling or recovery strategy yet.

This benchmarks a fixed policy, without updating weights. Seeds vary decisions and travel events, not 100 independently generated galaxies. Compare outcomes across worker counts to check reproducibility. Timing and game internals may vary. This does not measure frame-by-frame flight, combat, diplomacy, territorial victory, model fitting, or browser rendering. Do not extrapolate to full campaigns. For that benchmark first specify a reachable victory condition, implement the missing decisions and compare against actual browser saves.
