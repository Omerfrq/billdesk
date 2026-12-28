// Works out simple arithmetic such as "(8567 - 471) / 188". No eval: only numbers, + - * / and brackets.
export function calculate(expression) {
  const tokens =
    String(expression)
      .replace(/,/g, '')
      .match(/\d+(?:\.\d+)?|[-+*/()]|\S/g) ?? [];
  let i = 0;
  const fail = () => {
    throw new Error('Not simple arithmetic');
  };
  const factor = () => {
    const t = tokens[i++];
    if (t === '-') return -factor();
    if (t === '(') {
      const v = total();
      if (tokens[i++] !== ')') fail();
      return v;
    }
    return /^\d/.test(t ?? '') ? Number(t) : fail();
  };
  const product = () => {
    let v = factor();
    while (tokens[i] === '*' || tokens[i] === '/') v = tokens[i++] === '*' ? v * factor() : v / factor();
    return v;
  };
  const total = () => {
    let v = product();
    while (tokens[i] === '+' || tokens[i] === '-') v = tokens[i++] === '+' ? v + product() : v - product();
    return v;
  };
  const value = total();
  if (i < tokens.length || !Number.isFinite(value)) fail();
  return value;
}
export const numbersIn = (text) =>
  (String(text).match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, '')));
