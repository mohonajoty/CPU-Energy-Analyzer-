# CPU Power & Energy Analyzer

An interactive Computer Architecture project. The calculation engine is written in **C**, compiled to **WebAssembly**, and shown in a dark dashboard that also contains a built-in **Source Code Explorer**.

> Educational mathematical simulation. It does not measure real hardware or read CPU sensors.

## Abstract
The project estimates how workload type and intensity affect CPU power, execution time, utilization and energy on three simulated processors.

## Introduction
Power is the rate of energy use; energy is the total used. Efficient design needs both, because a fast CPU may draw more power yet finish sooner.

## Problem statement
Students find power and energy formulas abstract. This tool lets them change inputs and see the results immediately, with the C code behind them.

## Objectives
- Implement the dynamic power, total power, time and energy models in C.
- Run that C code in the browser through WebAssembly.
- Compare processors and visualize results with Chart.js.
- Keep the C source visible on GitHub and inside the website.

## Technologies used
C, Emscripten/WebAssembly, HTML5, CSS3, JavaScript, Chart.js, GitHub Actions, GitHub Pages.

## System architecture
```
User input -> JavaScript UI -> WebAssembly module -> C functions -> results -> cards, tables, charts
```

## C programming implementation
`src/cpu_simulator.c` contains `calculate_dynamic_power`, `calculate_total_power`, `estimate_execution_time`, `calculate_energy`, `calculate_cpu_utilization`, `run_simulation` and `compare_processors`, plus small getter functions that pass numbers to JavaScript. Units are SI throughout.

## Mathematical models
```
U         = workload base utilization x intensity factor   (max 1)
alpha     = CPU base activity x U
Pdynamic  = alpha x C x V^2 x f
Ptotal    = Pdynamic + Pstatic
Time      = instructions / (f x performance coefficient)
Energy    = Ptotal x Time
```

## Simulation workflow
Select workload, intensity and CPU, then Start simulation. JavaScript calls `run_simulation` and `compare_processors`, reads the results with getters, and updates cards, tables, analysis text and charts.

## Features
Four workloads, three intensities, three CPUs, comparison with highlighted best values, four charts, generated analysis, calculation trace, and a Source Code Explorer with C, JavaScript, HTML and CSS tabs and a function map.

## Limitations
Illustrative parameters, no cache, memory or thermal effects, a single-number performance model, and no hardware measurement.

## GitHub deployment (beginner steps)
1. Create a GitHub account, then **New repository** named `CPU-Energy-Analyzer` (public).
2. Upload every file and folder from this project (drag them into the repository page, including the hidden `.github` folder), then commit to `main`.
3. Open **Settings > Pages** and set **Source** to **GitHub Actions**.
4. Open the **Actions** tab. The workflow "Build C engine and deploy to GitHub Pages" runs on each push; you can also run it with **Run workflow**.
5. When it turns green, open `https://YOUR-USERNAME.github.io/CPU-Energy-Analyzer/`.

The workflow installs Emscripten, compiles `src/cpu_simulator.c` into `wasm/cpu_simulator.js` and `.wasm`, and publishes the site. The C source stays in the repository and is also served to the Source Code page.

### Running locally
Install Emscripten, run `./build.sh`, then `python3 -m http.server` and open http://localhost:8000. (Opening `index.html` directly from disk will not load WebAssembly.) To test only the C code: `gcc tests/native_test.c -lm -o t && ./t`.

## Conclusion
The project shows that the lowest-power processor is not always the lowest-energy one, using real C code running in the browser.
