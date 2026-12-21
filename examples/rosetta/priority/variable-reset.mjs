// The only change within each pair is where the previous value is
// initialized. Use positive values so the sentinel is never a match.
export const variableReset = {
  pageid: 14232,
  revision: 417716,
  name: ['remember', 'reset'],
  inputs: [[[1, 2, 2, 3, 4, 4, 5]], [[7, 7, 7]], [[3]]],
  expected: ['2 5 ', '', '1 2 ', '', '', ''],
  javascript: `function remember(values) {
  let matches = "";
  let previous = -1;
  for (let i = 0; i < values.length; i++) {
    if (previous === values[i]) {
      matches = \`\${matches}\${i} \`;
    }
    previous = values[i];
  }
  return matches;
}

function reset(values) {
  let matches = "";
  for (let i = 0; i < values.length; i++) {
    let previous = -1;
    if (previous === values[i]) {
      matches = \`\${matches}\${i} \`;
    }
    previous = values[i];
  }
  return matches;
}`,
  python: `def remember(numbers):
    answer = ""
    previous = -1
    i = 0
    while i < len(numbers):
        value = numbers[i]
        if value == previous:
            answer = f"{answer}{i} "
        previous = value
        i += 1
    return answer


def reset(numbers):
    answer = ""
    i = 0
    while i < len(numbers):
        previous = -1
        value = numbers[i]
        if value == previous:
            answer = f"{answer}{i} "
        previous = value
        i += 1
    return answer`,
  go: `func remember(items []int) string {
    output := ""
    previous := -1
    for pos := 0; pos < len(items); pos++ {
        if items[pos] == previous {
            output = fmt.Sprintf("%v%v ", output, pos)
        }
        previous = items[pos]
    }
    return output
}

func reset(items []int) string {
    output := ""
    for pos := 0; pos < len(items); pos++ {
        previous := -1
        if items[pos] == previous {
            output = fmt.Sprintf("%v%v ", output, pos)
        }
        previous = items[pos]
    }
    return output
}`,
  rust: `fn remember(values: Vec<i64>) -> String {
    let mut found = String::new();
    let mut previous = -1;
    let mut index: i64 = 0;
    while index < values.len() as i64 {
        let current = values[index as usize];
        if previous == current {
            found = format!("{}{} ", found, index);
        }
        previous = current;
        index += 1;
    }
    return found;
}

fn reset(values: Vec<i64>) -> String {
    let mut found = String::new();
    let mut index: i64 = 0;
    while index < values.len() as i64 {
        let mut previous = -1;
        let current = values[index as usize];
        if previous == current {
            found = format!("{}{} ", found, index);
        }
        previous = current;
        index += 1;
    }
    return found;
}`,
};
