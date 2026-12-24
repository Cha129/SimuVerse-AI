/**
 * A small, deliberately limited mathematical expression parser.
 * It never calls eval or Function(). Expressions are compiled once to reverse
 * Polish notation and evaluated with a fixed set of operators, functions and
 * named variables.
 */

export type Scope = Record<string, number>;

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' | 'u-' }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

type RpnToken =
  | { type: 'number'; value: number }
  | { type: 'variable'; name: string }
  | { type: 'op'; value: '+' | '-' | '*' | '/' | '^' | 'u-' }
  | { type: 'function'; name: string };

const MAX_EXPRESSION_LENGTH = 200;
const MAX_TOKENS = 140;
const MAX_DEPTH = 24;

export const ALLOWED_VARIABLES = new Set(['x', 'a', 'b', 'c', 'd']);
export const ALLOWED_CONSTANTS = new Set(['pi', 'e']);
export const ALLOWED_FUNCTIONS = new Set([
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'sinh',
  'cosh',
  'tanh',
  'exp',
  'ln',
  'log',
  'sqrt',
  'abs',
]);

function tokenize(input: string): Token[] {
  if (typeof input !== 'string') throw new SyntaxError('Expression must be text.');
  if (input.length === 0) throw new SyntaxError('Expression is empty.');
  if (input.length > MAX_EXPRESSION_LENGTH) throw new SyntaxError(`Expression is too long (maximum ${MAX_EXPRESSION_LENGTH} characters).`);
  const tokens: Token[] = [];
  let i = 0;
  const expectOperand = () => {
    const prev = tokens[tokens.length - 1];
    return !prev || prev.type === 'op' || prev.type === 'lparen' || prev.type === 'comma';
  };
  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (tokens.length >= MAX_TOKENS) throw new SyntaxError('Expression has too many tokens.');
    if (/[0-9.]/.test(ch)) {
      const match = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(input.slice(i));
      if (!match) throw new SyntaxError(`Invalid number near "${input.slice(i, i + 8)}".`);
      const value = Number(match[0]);
      if (!Number.isFinite(value)) throw new SyntaxError('Numeric literal is not finite.');
      tokens.push({ type: 'number', value });
      i += match[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(input.slice(i));
      if (!match) throw new SyntaxError('Invalid identifier.');
      tokens.push({ type: 'ident', value: match[0].toLowerCase() });
      i += match[0].length;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i += 1;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^') {
      if ((ch === '-' || ch === '+') && expectOperand()) {
        // Unary plus is a no-op; unary minus becomes a distinct right-associative operator.
        if (ch === '-') tokens.push({ type: 'op', value: 'u-' });
      } else {
        tokens.push({ type: 'op', value: ch });
      }
      i += 1;
      continue;
    }
    throw new SyntaxError(`Unsupported character "${ch}". Use numbers, x, a, b, c, d, pi, e, + − × ÷ ^ ( ) and the allowed functions.`);
  }
  return tokens;
}

const PRECEDENCE: Record<string, number> = { '+': 1, '-': 1, '*': 2, '/': 2, 'u-': 3, '^': 4 };
const RIGHT_ASSOCIATIVE = new Set(['^', 'u-']);
const FUNCTION_ARITY: Record<string, number> = Object.fromEntries(
  [...ALLOWED_FUNCTIONS].map((name) => [name, 1]),
);

function toRpn(tokens: Token[]): RpnToken[] {
  const output: RpnToken[] = [];
  const stack: Array<Token | { type: 'function'; value: string }> = [];
  let depth = 0;
  let expectOperand = true;

  const popWhile = (predicate: (token: Token | { type: 'function'; value: string }) => boolean) => {
    while (stack.length > 0 && predicate(stack[stack.length - 1])) {
      const token = stack.pop()!;
      if (token.type === 'op') output.push({ type: 'op', value: token.value });
      else if (token.type === 'function') output.push({ type: 'function', name: token.value });
    }
  };

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.type === 'number') {
      if (!expectOperand) throw new SyntaxError('Missing operator before a number.');
      output.push({ type: 'number', value: token.value });
      expectOperand = false;
    } else if (token.type === 'ident') {
      if (!expectOperand) throw new SyntaxError(`Missing operator before "${token.value}". Use * for multiplication.`);
      const next = tokens[index + 1];
      if (next && next.type === 'lparen') {
        if (!ALLOWED_FUNCTIONS.has(token.value)) throw new SyntaxError(`Unknown function "${token.value}".`);
        stack.push({ type: 'function', value: token.value });
      } else if (ALLOWED_VARIABLES.has(token.value) || ALLOWED_CONSTANTS.has(token.value)) {
        output.push({ type: 'variable', name: token.value });
        expectOperand = false;
      } else {
        throw new SyntaxError(`Unknown identifier "${token.value}". Allowed variables: x, a, b, c, d; constants: pi, e.`);
      }
    } else if (token.type === 'lparen') {
      if (!expectOperand) throw new SyntaxError('Missing operator before "(". Use * for multiplication.');
      depth += 1;
      if (depth > MAX_DEPTH) throw new SyntaxError('Expression is nested too deeply.');
      stack.push(token);
      expectOperand = true;
    } else if (token.type === 'rparen') {
      if (expectOperand) throw new SyntaxError('Empty parentheses or missing value before ")".');
      let found = false;
      while (stack.length > 0) {
        const top = stack.pop()!;
        if (top.type === 'lparen') {
          found = true;
          break;
        }
        if (top.type === 'op') output.push({ type: 'op', value: top.value });
        else if (top.type === 'function') output.push({ type: 'function', name: top.value });
      }
      if (!found) throw new SyntaxError('Unmatched closing parenthesis.');
      depth -= 1;
      if (stack.length > 0 && stack[stack.length - 1].type === 'function') {
        const fn = stack.pop()!;
        if (fn.type === 'function') output.push({ type: 'function', name: fn.value });
      }
      expectOperand = false;
    } else if (token.type === 'comma') {
      if (expectOperand) throw new SyntaxError('Missing argument before comma.');
      let found = false;
      while (stack.length > 0) {
        const top = stack.pop()!;
        if (top.type === 'lparen') {
          found = true;
          stack.push(top);
          break;
        }
        if (top.type === 'op') output.push({ type: 'op', value: top.value });
        else if (top.type === 'function') output.push({ type: 'function', name: top.value });
      }
      if (!found) throw new SyntaxError('Comma outside a function call.');
      // All supported functions take exactly one argument.
      const fnBelow = stack.length > 1 ? stack[stack.length - 2] : null;
      if (!fnBelow || fnBelow.type !== 'function') throw new SyntaxError('Commas are not supported outside single-argument functions.');
      throw new SyntaxError('All supported functions take exactly one argument.');
    } else if (token.type === 'op') {
      if (token.value === 'u-') {
        if (!expectOperand) throw new SyntaxError('Unexpected unary minus.');
        // Prefix operators bind to the upcoming operand; never pop the stack here.
        stack.push(token);
        expectOperand = true;
        continue;
      }
      if (expectOperand) {
        throw new SyntaxError(`Missing value before "${token.value}".`);
      }
      while (stack.length > 0) {
        const top = stack[stack.length - 1];
        if (top.type === 'lparen') break;
        if (top.type === 'function') {
          const popped = stack.pop()!;
          if (popped.type === 'function') output.push({ type: 'function', name: popped.value });
          continue;
        }
        if (top.type !== 'op') break;
        const topPrec = PRECEDENCE[top.value];
        const curPrec = PRECEDENCE[token.value];
        const shouldPop = RIGHT_ASSOCIATIVE.has(token.value) ? topPrec > curPrec : topPrec >= curPrec;
        if (!shouldPop) break;
        stack.pop();
        output.push({ type: 'op', value: top.value });
      }
      stack.push(token);
      expectOperand = true;
    }
  }
  if (expectOperand) throw new SyntaxError('Expression ends with an operator or "(".');
  while (stack.length > 0) {
    const top = stack.pop()!;
    if (top.type === 'lparen') throw new SyntaxError('Unmatched opening parenthesis.');
    if (top.type === 'function') throw new SyntaxError(`Function "${top.value}" is missing parentheses.`);
    if (top.type === 'op') output.push({ type: 'op', value: top.value });
  }
  if (output.length > MAX_TOKENS) throw new SyntaxError('Expression is too complex.');
  return output;
}

function applyFunction(name: string, value: number): number {
  switch (name) {
    case 'sin':
      return Math.sin(value);
    case 'cos':
      return Math.cos(value);
    case 'tan':
      return Math.tan(value);
    case 'asin':
      return Math.asin(value);
    case 'acos':
      return Math.acos(value);
    case 'atan':
      return Math.atan(value);
    case 'sinh':
      return Math.sinh(value);
    case 'cosh':
      return Math.cosh(value);
    case 'tanh':
      return Math.tanh(value);
    case 'exp':
      return Math.exp(value);
    case 'ln':
      return Math.log(value);
    case 'log':
      return Math.log10(value);
    case 'sqrt':
      return Math.sqrt(value);
    case 'abs':
      return Math.abs(value);
    default:
      return Number.NaN;
  }
}

export interface CompiledExpression {
  source: string;
  rpn: RpnToken[];
  /** Evaluates the expression. Returns NaN when the result is not finite. */
  evaluate: (scope: Scope) => number;
}

export function compileExpression(expression: string): CompiledExpression {
  const tokens = tokenize(expression);
  const rpn = toRpn(tokens);
  // Validate variable names once more so the evaluator only sees known names.
  for (const token of rpn) {
    if (token.type === 'variable' && !ALLOWED_VARIABLES.has(token.name) && !ALLOWED_CONSTANTS.has(token.name)) {
      throw new SyntaxError(`Unknown variable "${token.name}".`);
    }
    if (token.type === 'function' && !ALLOWED_FUNCTIONS.has(token.name)) {
      throw new SyntaxError(`Unknown function "${token.name}".`);
    }
  }
  const evalRpn = (scope: Scope): number => {
    const stack: number[] = [];
    for (const token of rpn) {
      if (token.type === 'number') {
        stack.push(token.value);
      } else if (token.type === 'variable') {
        const value =
          token.name === 'pi'
            ? Math.PI
            : token.name === 'e'
              ? Math.E
              : scope[token.name];
        if (value === undefined || !Number.isFinite(value)) return Number.NaN;
        stack.push(value);
      } else if (token.type === 'function') {
        if (stack.length < FUNCTION_ARITY[token.name]) return Number.NaN;
        const value = stack.pop()!;
        stack.push(applyFunction(token.name, value));
      } else {
        if (token.value === 'u-') {
          if (stack.length < 1) return Number.NaN;
          stack.push(-stack.pop()!);
          continue;
        }
        if (stack.length < 2) return Number.NaN;
        const b = stack.pop()!;
        const a = stack.pop()!;
        let result: number;
        switch (token.value) {
          case '+':
            result = a + b;
            break;
          case '-':
            result = a - b;
            break;
          case '*':
            result = a * b;
            break;
          case '/':
            result = b === 0 ? Number.NaN : a / b;
            break;
          case '^':
            result = Math.pow(a, b);
            break;
          default:
            result = Number.NaN;
        }
        stack.push(result);
      }
      if (stack.length > 80) return Number.NaN;
    }
    if (stack.length !== 1) return Number.NaN;
    const value = stack[0];
    return Number.isFinite(value) ? value : Number.NaN;
  };
  return { source: expression, rpn, evaluate: evalRpn };
}

export function validateExpression(expression: string): { valid: true } | { valid: false; error: string } {
  try {
    compileExpression(expression);
    return { valid: true };
  } catch (error) {
    return { valid: false, error: error instanceof Error ? error.message : 'Invalid expression.' };
  }
}

export function evaluateExpression(expression: string, x: number, coefficients: Partial<Scope> = {}): number {
  const compiled = compileExpression(expression);
  return compiled.evaluate({ a: 0, b: 0, c: 0, d: 0, x, ...coefficients });
}
