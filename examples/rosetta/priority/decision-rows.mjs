import { withText } from './strings.mjs';

// Columns follow the pinned printer example. Rows are predicates on
// (prints, flashing red light, recognized). All eight combinations occur.
const answers = [
  [0, 0, 0],
  [0, 0, 1],
  [0, 1, 0],
  [0, 1, 1],
  [1, 0, 0],
  [1, 0, 1],
  [1, 1, 0],
  [1, 1, 1],
];
const printer = withText({
  pageid: 6636,
  revision: 420813,
  name: 'troubleshoot',
  inputs: answers,
  expected: [
    'Check power; Check connection; Install software',
    'Clear jam',
    'Check connection; Install software; Check ink',
    'Check ink; Clear jam',
    'Install software',
    'No action',
    'Install software',
    'Check ink',
  ],
  javascript: `function troubleshoot(prints, flashing, recognized) {
  const rules = ["10000000", "10100000", "10101010", "00110001", "01010000"];
  const actions = ["Check power", "Check connection", "Install software", "Check ink", "Clear jam"];
  const column = 4 * prints + 2 * flashing + recognized;
  let out = "";
  for (let i = 0; i < rules.length; i++) {
    if (ut_scalar_at(rules[i], column) === "1") {
      if (out !== "") {
        out += "; ";
      }
      out += actions[i];
    }
  }
  if (out === "") {
    return "No action";
  }
  return out;
}`,
  python: `def troubleshoot(prints, flashing, recognized):
    rules = ["10000000", "10100000", "10101010", "00110001", "01010000"]
    actions = ["Check power", "Check connection", "Install software", "Check ink", "Clear jam"]
    column = 4 * prints + 2 * flashing + recognized
    out = ""
    for i in range(len(rules)):
        if ut_scalar_at(rules[i], column) == "1":
            if out != "":
                out += "; "
            out += actions[i]
    if out == "":
        return "No action"
    return out`,
  go: `func troubleshoot(prints int, flashing int, recognized int) string {
  rules := []string{"10000000", "10100000", "10101010", "00110001", "01010000"}
  actions := []string{"Check power", "Check connection", "Install software", "Check ink", "Clear jam"}
  column := 4 * prints + 2 * flashing + recognized
  out := ""
  for i := 0; i < len(rules); i++ {
    if ut_scalar_at(rules[i], column) == "1" {
      if out != "" {
        out += "; "
      }
      out += actions[i]
    }
  }
  if out == "" {
    return "No action"
  }
  return out
}`,
  rust: `fn troubleshoot(prints: i64, flashing: i64, recognized: i64) -> String {
  let rules = vec![String::from("10000000"), String::from("10100000"), String::from("10101010"), String::from("00110001"), String::from("01010000")];
  let actions = vec![String::from("Check power"), String::from("Check connection"), String::from("Install software"), String::from("Check ink"), String::from("Clear jam")];
  let column = 4 * prints + 2 * flashing + recognized;
  let mut out = String::new();
  for i in 0..rules.len() as i64 {
    if ut_scalar_at(&rules[i as usize], column) == "1" {
      if out != "" {
        out.push_str("; ");
      }
      out.push_str(&actions[i as usize]);
    }
  }
  if out == "" {
    return String::from("No action");
  }
  return out;
}`,
});
export const decisionRows = [printer];
