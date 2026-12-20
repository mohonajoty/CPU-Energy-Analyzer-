# Project Report: CPU Power & Energy Analyzer

## 1. Introduction
Modern processors are limited by power and energy as much as by speed. This project builds a C-based simulation that shows how workloads change CPU power, execution time, utilization and energy.

## 2. Objectives
Implement standard power models in C; run them in a browser through WebAssembly; compare three simulated processors; make the source code visible for study.

## 3. Theory
Dynamic power: P = alpha C V^2 f. Static power is leakage and is drawn whenever the chip is powered. Energy is power integrated over time; here Energy = P_total x t. Execution time is estimated as instructions / (f x IPC-like coefficient).

## 4. Design
Layers: (1) C engine, the only place formulas exist; (2) WebAssembly build by Emscripten; (3) JavaScript interface; (4) Chart.js visualization; (5) GitHub Actions deployment. The engine holds workload, intensity and CPU tables and exposes `run_simulation`, `compare_processors` and number getters.

## 5. Model parameters
Workloads (giga-instructions at Medium / base utilization): Web 4 / 30%, Data 20 / 65%, Video 60 / 90%, Compression 30 / 75%. Intensity: Low 0.5x size, 0.75x utilization; Medium 1x, 1x; High 2x, 1.2x. CPU A: 3.0 GHz, 1.10 V, 20 nF, 0.50, 12 W, 4.0. CPU B: 4.2 GHz, 1.30 V, 24 nF, 0.55, 22 W, 5.0. CPU C: 2.2 GHz, 0.90 V, 16 nF, 0.45, 9 W, 3.0. All values are illustrative.

## 6. Verification
`tests/native_test.c` compiles the C engine natively, checks Energy = Power x Time for every workload, intensity and CPU, checks that comparison and single runs agree, and checks that invalid input is rejected.

## 7. Results and discussion
CPU B is always fastest. CPU C has the lowest power. For heavy loads CPU C also has the lowest energy; for light Web Browsing loads CPU A can use less energy because static power dominates at low utilization. This demonstrates that power, time and energy rank processors differently.

## 8. Limitations
No caches, memory, thermal or multi-core scheduling effects; parameters are not real products; no hardware measurement was performed.

## 9. Conclusion
A small C model, shown through WebAssembly, makes the relationship between power, time and energy concrete and testable.

## 10. References
Hennessy and Patterson, Computer Architecture: A Quantitative Approach (power and energy chapters). Emscripten documentation. Chart.js documentation.
