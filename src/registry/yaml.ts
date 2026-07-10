interface ParsedLine {
  indent: number;
  content: string;
}

export type YamlValue =
  | string
  | number
  | boolean
  | null
  | YamlValue[]
  | { [key: string]: YamlValue };

export function parseYaml(raw: string): YamlValue {
  const lines = raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => {
      const withoutComment = stripComment(line);
      return withoutComment.trim().length === 0
        ? null
        : {
            indent: withoutComment.match(/^ */)?.[0].length ?? 0,
            content: withoutComment.trimEnd().trimStart()
          };
    })
    .filter((line): line is ParsedLine => line !== null);

  if (lines.length === 0) {
    return {};
  }

  const [value, index] = parseBlock(lines, 0, lines[0].indent);
  if (index !== lines.length) {
    throw new Error(`Invalid YAML near: ${lines[index]?.content ?? "end of file"}`);
  }

  return value;
}

function parseBlock(
  lines: ParsedLine[],
  startIndex: number,
  indent: number
): [YamlValue, number] {
  const first = lines[startIndex];
  if (first === undefined) {
    return [{}, startIndex];
  }

  if (first.indent < indent) {
    return [{}, startIndex];
  }

  if (first.indent === indent && first.content.startsWith("- ")) {
    return parseArray(lines, startIndex, indent);
  }

  return parseObject(lines, startIndex, indent);
}

function parseObject(
  lines: ParsedLine[],
  startIndex: number,
  indent: number
): [{ [key: string]: YamlValue }, number] {
  const result: { [key: string]: YamlValue } = {};
  let index = startIndex;

  while (index < lines.length) {
    const line = lines[index];
    if (line === undefined || line.indent < indent) {
      break;
    }
    if (line.indent > indent) {
      throw new Error(`Unexpected indentation near: ${line.content}`);
    }
    if (line.content.startsWith("- ")) {
      break;
    }

    const parsed = parseKeyValue(line.content);
    if (parsed.value.length > 0) {
      result[parsed.key] = parseScalar(parsed.value);
      index += 1;
      continue;
    }

    const next = lines[index + 1];
    if (next === undefined || next.indent <= indent) {
      result[parsed.key] = null;
      index += 1;
      continue;
    }

    const [child, nextIndex] = parseBlock(lines, index + 1, next.indent);
    result[parsed.key] = child;
    index = nextIndex;
  }

  return [result, index];
}

function parseArray(lines: ParsedLine[], startIndex: number, indent: number): [YamlValue[], number] {
  const result: YamlValue[] = [];
  let index = startIndex;

  while (index < lines.length) {
    const line = lines[index];
    if (line === undefined || line.indent < indent) {
      break;
    }
    if (line.indent > indent) {
      throw new Error(`Unexpected indentation near: ${line.content}`);
    }
    if (!line.content.startsWith("- ")) {
      break;
    }

    const item = line.content.slice(2).trim();
    if (item.length === 0) {
      const next = lines[index + 1];
      if (next === undefined || next.indent <= indent) {
        result.push(null);
        index += 1;
      } else {
        const [child, nextIndex] = parseBlock(lines, index + 1, next.indent);
        result.push(child);
        index = nextIndex;
      }
      continue;
    }

    if (/^[A-Za-z0-9_-]+:/.test(item)) {
      const parsed = parseKeyValue(item);
      const objectItem: { [key: string]: YamlValue } = {};
      objectItem[parsed.key] = parsed.value.length > 0 ? parseScalar(parsed.value) : null;
      index += 1;

      const next = lines[index];
      if (next !== undefined && next.indent > indent) {
        const [child, nextIndex] = parseObject(lines, index, next.indent);
        Object.assign(objectItem, child);
        index = nextIndex;
      }

      result.push(objectItem);
      continue;
    }

    result.push(parseScalar(item));
    index += 1;
  }

  return [result, index];
}

function parseKeyValue(content: string): { key: string; value: string } {
  const index = content.indexOf(":");
  if (index === -1) {
    throw new Error(`Expected key/value pair near: ${content}`);
  }

  return {
    key: content.slice(0, index).trim(),
    value: content.slice(index + 1).trim()
  };
}

function parseScalar(input: string): YamlValue {
  if (input === "[]") {
    return [];
  }
  if (input === "{}") {
    return {};
  }
  if (input === "true") {
    return true;
  }
  if (input === "false") {
    return false;
  }
  if (input === "null" || input === "~") {
    return null;
  }
  if (/^-?\d+(\.\d+)?$/.test(input)) {
    return Number(input);
  }
  if (
    (input.startsWith('"') && input.endsWith('"')) ||
    (input.startsWith("'") && input.endsWith("'"))
  ) {
    return input.slice(1, -1);
  }

  return input;
}

function stripComment(line: string): string {
  let inSingle = false;
  let inDouble = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === "'" && !inDouble) {
      inSingle = !inSingle;
    }
    if (char === '"' && !inSingle) {
      inDouble = !inDouble;
    }
    if (char === "#" && !inSingle && !inDouble) {
      return line.slice(0, index);
    }
  }

  return line;
}
