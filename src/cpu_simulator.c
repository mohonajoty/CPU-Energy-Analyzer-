/*
 * cpu_simulator.c - CPU Power & Energy Analyzer: calculation engine
 *
 * Educational mathematical model (NOT a hardware measurement).
 * Compiled to WebAssembly with Emscripten; the website calls these functions.
 *
 * SI units everywhere: Hz, Farad, Volt, Watt, second, Joule.
 *
 * Model:
 *   utilization U      = workload base utilization x intensity factor (max 1.0)
 *   activity factor a  = CPU base activity x U
 *   P_dynamic          = a x C x V^2 x f
 *   P_total            = P_dynamic + P_static
 *   time               = instructions / (f x performance coefficient)
 *   Energy             = P_total x time
 */
#include <stddef.h>

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#define EXPORT EMSCRIPTEN_KEEPALIVE   /* keep function visible to JavaScript */
#else
#define EXPORT                        /* plain C build (native tests) */
#endif

#define NUM_WORKLOADS 4
#define NUM_INTENSITIES 3
#define NUM_CPUS 3

/* ---------- Model data ---------- */

typedef struct {
    const char *name;
    double giga_instructions;   /* workload size at MEDIUM intensity (1e9 instr) */
    double base_utilization;    /* fraction of CPU busy at MEDIUM intensity      */
} Workload;

typedef struct {
    const char *name;
    double size_factor;         /* scales the number of instructions */
    double utilization_factor;  /* scales CPU utilization            */
} Intensity;

typedef struct {
    const char *name;
    double frequency_hz;        /* operating frequency f            */
    double voltage_v;           /* supply voltage V                 */
    double capacitance_f;       /* effective switched capacitance C */
    double base_activity;       /* activity factor at 100% load     */
    double static_power_w;      /* leakage power P_static           */
    double perf_coeff;          /* instructions per cycle (all cores) */
} Cpu;

static const Workload WORKLOADS[NUM_WORKLOADS] = {
    { "Web Browsing",     4.0, 0.30 },
    { "Data Processing", 20.0, 0.65 },
    { "Video Processing",60.0, 0.90 },
    { "File Compression",30.0, 0.75 }
};

static const Intensity INTENSITIES[NUM_INTENSITIES] = {
    { "Low",    0.5, 0.75 },
    { "Medium", 1.0, 1.00 },
    { "High",   2.0, 1.20 }
};

/* Illustrative educational processors, not real products. */
static const Cpu CPUS[NUM_CPUS] = {
    { "CPU A (Balanced)",    3.0e9, 1.10, 2.0e-8, 0.50, 12.0, 4.0 },
    { "CPU B (Performance)", 4.2e9, 1.30, 2.4e-8, 0.55, 22.0, 5.0 },
    { "CPU C (Efficient)",   2.2e9, 0.90, 1.6e-8, 0.45,  9.0, 3.0 }
};

/* ---------- Result structure ---------- */

typedef struct {
    int    workload, intensity, cpu;
    double utilization;      /* 0..1 */
    double activity;         /* alpha */
    double dynamic_power;    /* W */
    double static_power;     /* W */
    double total_power;      /* W */
    double exec_time;        /* s */
    double energy;           /* J */
    double instructions;     /* count */
} SimResult;

/* Field ids used by the getter functions (JavaScript uses the same numbers). */
enum { F_UTIL, F_ACTIVITY, F_DYNAMIC, F_STATIC, F_TOTAL, F_TIME, F_ENERGY, F_INSTR };
/* Metrics for cmp_best(): lowest power, fastest time, lowest energy. */
enum { M_POWER, M_TIME, M_ENERGY };

static SimResult last_result;
static SimResult comparison[NUM_CPUS];
static int best_index[3];

static int valid(int w, int i, int c) {
    return w >= 0 && w < NUM_WORKLOADS && i >= 0 && i < NUM_INTENSITIES &&
           c >= 0 && c < NUM_CPUS;
}

/* ---------- Formulas ---------- */

/* P_dynamic = alpha x C x V^2 x f   (Watts) */
double calculate_dynamic_power(double alpha, double capacitance, double voltage, double frequency) {
    return alpha * capacitance * voltage * voltage * frequency;
}

/* P_total = P_dynamic + P_static   (Watts) */
double calculate_total_power(double dynamic_power, double static_power) {
    return dynamic_power + static_power;
}

/* time = instructions / (f x performance coefficient)   (seconds) */
double estimate_execution_time(double instructions, double frequency, double perf_coeff) {
    return instructions / (frequency * perf_coeff);
}

/* Energy = P_total x time   (Joules) */
double calculate_energy(double total_power, double exec_time) {
    return total_power * exec_time;
}

/* Utilization = workload base utilization x intensity factor, capped at 100%. */
double calculate_cpu_utilization(int w, int i) {
    double u = WORKLOADS[w].base_utilization * INTENSITIES[i].utilization_factor;
    return u > 1.0 ? 1.0 : u;
}

/* ---------- Simulation ---------- */

static SimResult simulate(int w, int i, int c) {
    SimResult r;
    const Cpu *cpu = &CPUS[c];
    r.workload = w; r.intensity = i; r.cpu = c;
    r.utilization   = calculate_cpu_utilization(w, i);
    r.activity      = cpu->base_activity * r.utilization;
    r.dynamic_power = calculate_dynamic_power(r.activity, cpu->capacitance_f,
                                              cpu->voltage_v, cpu->frequency_hz);
    r.static_power  = cpu->static_power_w;
    r.total_power   = calculate_total_power(r.dynamic_power, r.static_power);
    r.instructions  = WORKLOADS[w].giga_instructions * 1e9 * INTENSITIES[i].size_factor;
    r.exec_time     = estimate_execution_time(r.instructions, cpu->frequency_hz, cpu->perf_coeff);
    r.energy        = calculate_energy(r.total_power, r.exec_time);
    return r;
}

static double field(const SimResult *r, int f) {
    switch (f) {
        case F_UTIL:    return r->utilization;
        case F_ACTIVITY:return r->activity;
        case F_DYNAMIC: return r->dynamic_power;
        case F_STATIC:  return r->static_power;
        case F_TOTAL:   return r->total_power;
        case F_TIME:    return r->exec_time;
        case F_ENERGY:  return r->energy;
        case F_INSTR:   return r->instructions;
    }
    return 0.0;
}

/* Runs one simulation and stores it. Returns 0 on success, -1 on bad input. */
EXPORT int run_simulation(int workload, int intensity, int cpu) {
    if (!valid(workload, intensity, cpu)) return -1;
    last_result = simulate(workload, intensity, cpu);
    return 0;
}

/* Simulates all CPUs under identical conditions and finds the best of each metric. */
EXPORT int compare_processors(int workload, int intensity) {
    int c, m;
    if (!valid(workload, intensity, 0)) return -1;
    for (c = 0; c < NUM_CPUS; c++) comparison[c] = simulate(workload, intensity, c);
    for (m = 0; m < 3; m++) best_index[m] = 0;
    for (c = 1; c < NUM_CPUS; c++) {
        if (comparison[c].total_power < comparison[best_index[M_POWER]].total_power)  best_index[M_POWER]  = c;
        if (comparison[c].exec_time   < comparison[best_index[M_TIME]].exec_time)     best_index[M_TIME]   = c;
        if (comparison[c].energy      < comparison[best_index[M_ENERGY]].energy)      best_index[M_ENERGY] = c;
    }
    return 0;
}

/* ---------- Getters (simple numbers cross the C/JS boundary safely) ---------- */

EXPORT double sim_result(int f)            { return field(&last_result, f); }
EXPORT double cmp_result(int cpu, int f)   { return (cpu >= 0 && cpu < NUM_CPUS) ? field(&comparison[cpu], f) : 0.0; }
EXPORT int    cmp_best(int metric)         { return (metric >= 0 && metric < 3) ? best_index[metric] : 0; }

/* CPU parameter ids: 0 f, 1 V, 2 C, 3 base activity, 4 static power, 5 performance coefficient */
EXPORT double cpu_param(int c, int p) {
    if (c < 0 || c >= NUM_CPUS) return 0.0;
    switch (p) {
        case 0: return CPUS[c].frequency_hz;
        case 1: return CPUS[c].voltage_v;
        case 2: return CPUS[c].capacitance_f;
        case 3: return CPUS[c].base_activity;
        case 4: return CPUS[c].static_power_w;
        case 5: return CPUS[c].perf_coeff;
    }
    return 0.0;
}

/* Workload parameter ids: 0 giga-instructions (medium), 1 base utilization */
EXPORT double workload_param(int w, int p) {
    if (w < 0 || w >= NUM_WORKLOADS) return 0.0;
    return p == 0 ? WORKLOADS[w].giga_instructions : WORKLOADS[w].base_utilization;
}

/* Intensity parameter ids: 0 size factor, 1 utilization factor */
EXPORT double intensity_param(int i, int p) {
    if (i < 0 || i >= NUM_INTENSITIES) return 0.0;
    return p == 0 ? INTENSITIES[i].size_factor : INTENSITIES[i].utilization_factor;
}
