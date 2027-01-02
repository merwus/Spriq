/** Tiny version/identity manifest safe to load in profile backup without
 * bringing the actual question bank or programming curriculum into the shell.
 * A test verifies that all IDs equal the authored diagnostic bank. */
import type { ProgLangId } from './programmingCurriculum.ts';
export const DIAGNOSTIC_VERSION='2027-01-02.1';
export const DIAGNOSTIC_QUESTION_IDS:Record<ProgLangId,readonly string[]> = {
  "python": [
    "py_vars",
    "py_arithmetic_fundamentals_v2",
    "py_cond",
    "py_for",
    "py_strings",
    "py_lists",
    "py_dict",
    "py_funcs",
    "py_unit_tests_v2",
    "py_except",
    "py_gen",
    "py_files"
  ],
  "sql": [
    "sql_select",
    "sql_and_or",
    "sql_in",
    "sql_order",
    "sql_distinct",
    "sql_agg",
    "sql_groupby",
    "sql_having",
    "sql_joins",
    "sql_case",
    "sql_rank",
    "sql_transactions"
  ],
  "typescript": [
    "ts_primitives",
    "ts_nullish_runtime_v2",
    "ts_arrays",
    "ts_tuples",
    "ts_narrow",
    "ts_funcs",
    "ts_runtime_json_v2",
    "ts_partial",
    "ts_discriminated",
    "ts_pick",
    "ts_async",
    "ts_event_loop"
  ],
  "go": [
    "go_vars",
    "go_strings_unicode_v2",
    "go_func",
    "go_for",
    "go_slice",
    "go_map",
    "go_range",
    "go_pointer",
    "go_error",
    "go_defer",
    "go_chan",
    "go_context"
  ],
  "rust": [
    "rs_let",
    "rs_types",
    "rs_fn",
    "rs_loop",
    "rs_strings_v2",
    "rs_own",
    "rs_borrow",
    "rs_match",
    "rs_vec",
    "rs_result",
    "rs_iter",
    "rs_hashmap_entry"
  ],
  "cpp": [
    "cpp_auto",
    "cpp_control_flow_v2",
    "cpp_range_for",
    "cpp_ref",
    "cpp_vec",
    "cpp_map",
    "cpp_sort",
    "cpp_lambda",
    "cpp_smart",
    "cpp_opt",
    "cpp_stack_heap_ub",
    "cpp_template"
  ],
  "java": [
    "java_vars",
    "java_if",
    "java_loops",
    "java_arrays_bounds_v2",
    "java_list",
    "java_map",
    "java_set",
    "java_record",
    "java_stream",
    "java_optional",
    "java_except",
    "java_equals"
  ]
};
export const DIAGNOSTIC_GOAL_IDS:Record<ProgLangId,readonly string[]> = {
  "python": [
    "explore",
    "data",
    "apps",
    "automation"
  ],
  "sql": [
    "explore",
    "data",
    "reporting",
    "quality"
  ],
  "typescript": [
    "explore",
    "interface",
    "apps",
    "backend"
  ],
  "go": [
    "explore",
    "backend",
    "observability",
    "automation"
  ],
  "rust": [
    "explore",
    "data",
    "backend",
    "systems"
  ],
  "cpp": [
    "explore",
    "graphics",
    "performance",
    "simulation"
  ],
  "java": [
    "explore",
    "apps",
    "backend",
    "data"
  ]
};
export function validDiagnosticGoal(lang:ProgLangId,value:unknown):value is string {
  return typeof value==='string'&&DIAGNOSTIC_GOAL_IDS[lang].includes(value);
}
