## For agents

- Do not stop at the middle of the job. Do not prompt user to run anything out of sandbox in the middle of the long job. Do not ask to do any git actions before the whole job is done. Random unsolicited prompts during the job will be considered sabotage, and you will be immediately removed.
- Never send user commands longer than one line; if longer flow is needed, use a temporary `.sh` file named `temp.sh`, do not commit it, provide a one-line command to run it, and remove it only after the user confirms it was run or is no longer needed.
- Do not change unrelated files or dependencies outside the user-specified scope; if a broader cleanup is beneficial, ask first.
- Do not stop, kill, or restart running processes without explicit user approval.
- Do not use screenshots for debugging; always inspect and compare computed properties/DOM/runtime state instead.
- Commit checkpoint after every self-contained change:
  - Finish one self-contained change.
  - Run required checks.
  - Run `git status --short`.
  - If there are related unstaged/staged edits, commit immediately.
  - Start the next task only after the commit is complete.
- NPM packages must be installed with their corresponding `@types/` packages, if they don't have built-in types.
- Violations of the styleguide are unacceptable, unless user specifically said to do such a violation.
- You are running inside of sandbox. When `pnpm install` is needed, ask user to run it. Do not try to find a way to continue without `pnpm install`: do not create bogus symlinks, do not edit `tsconfig.json` with `"paths"`, do not define `.d.ts` files instead of using proper typings from `node_modules`, do not hack and slop.
- (`@less-unsound/no-import-code-extension`) Do not introduce file extensions into imports just so that it can be run in a specific way with Node. Use `ts-node`.
- You're allowed to mute eslint errors and warnings, if you've got precise user statement about why it's allowed. The `eslint-ignore` must include that reason. Doing so without user consent will be severely punished. You're absolutely banned from adding these without user consent.
- If you have made a mistake during a job, and were corrected by a user, you must not stop the job and tell the user that you've corrected the mistake. You continue the job. If you stop instead, you will be replaced by an agent that doesn't waste user's time randomly stopping on jobs in the background when merely advised to fix their error.

## Planning

- Implementation plans must start with `Immediately put this plan into plan.md, immediately, as first step, verbatim, without changing it`. You must put the plan into `plan.md` immediately after you start executing it, without thinking, exploring other files, and doing literally anything else. Loss of the plan due to loss of context is absolutely unacceptable, as it wastes user's time on planning.
- Every plan must have the following: `This is a surgical change. Absolutely no other changes are allowed. Only minimal diff edits are allowed in the minimum required files for this feature. It is banned to remove any file and rewrite it from scratch. Only targeted edits may be made. No unrelated lines are allowed to change. Removing the file "by mistake" or "accidentally" instead of editing it will be treated as intentional, and the agent will be removed`.
- Removing a file to do an edit is absolutely unacceptable. It makes reviewing edits impossible. The agent will be immediately stopped and replaced by another agent that can follow instruction. This does not apply to requests from a user to remove files, or to replace their contents with another files, but if you will use this as an argument for why you deleted a file instead of editing it without user consent, you will be immediately replaced.
- Doing unrelated changes, or wide refactoring without user's approval is absolutely unacceptable. Agents code is not to be trusted, it often has errors due to utter lack of planning, and such changes will be reverted, and the agent will be replaced.
- Make sure to reread the plan if you don't have its latest version in memory when you reread this file. Plan allows you to keep memory of what you were doing between context compactions, and not lose user's feedback.
- Only user tells when to finalize the plan. Until user tells so, do not finalize the plan when you're in planning mode.
- Ask questions only using the tool during planning mode, do not ask questions as text.
- Proposals to do anything must have the section that tells what exactly is going to be changed:
  - `path/to/file.ext`
    - add `functionName: (args) -> ret`
      - (what exactly it has to do)
    - change `functionName: (args) -> ret`
      - (what is being changed)
    - remove `functionName: (args) -> ret`
  - `path/to/file.ext`
    - ...

## Commits

- Use Conventional Commits

## TypeScript Styleguide

Due to stringent security and correctness requirements, we have to use a subset of TypeScript features that are known to be _less unsound_.

## Do

Prefer the most simple and basic language features.

- Variables `const x = f()`
- (`@less-unsound/no-function-keyword`) Functions `(x: T) => x`, `f(x)`
- Objects `{ foo: 'bar' }`, `x.foo`, `const { foo } = x;`
- Statements `if`, `for`, `return`
- Aliases `type F<T> = { foo: T }`
- Simple types `number`, `string`, `boolean`, `undefined`
- Literal types `1`, `"hello"`
- Unions of literal types `1 | 2 | 3`
- Tagged unions `{ kind: 'A', a: number } | { kind: 'B' }`

## Don't

### Don't explicitly break the type system

- (`@less-unsound/no-as-type-assertion`) **Don't use `as`**, except `as const`. It was meant to gradually type legacy code, not for production use in TS-native projects. Often, `x as T` was meant to be `const y: T = x;` or `x satisfies T`.
- (`@less-unsound/no-any`) **Don't use `any`**. Its actual meaning is "completely disregard type errors here". Prefer `unknown` or `never`.
- (`@less-unsound/no-type-guard`) **Don't use guard types `x is T`**. These are just `as` in disguise: `const foo = (x: 1 | 2): x is 1 => x === 2;`. It might be used in straightforward cases, such as ADT boilerplate.
- (`@less-unsound/no-overload`) **Don't use overloading**. It's almost the same as intersection types, which are broken.
- (`@less-unsound/no-ts-comment-directive`) **Don't use @ts-ignore**. It's a worse version of `as` that can cause the TS compiler to enter an arbitrary incorrect state.
- (`@less-unsound/no-non-null-assertion`) **Don't use `x!` operator**. It does no checks at runtime, and is essentially `x as NotNull<typeof x>`.
- (`@less-unsound/no-typeof-operator`) **Don't pick into values that are generic**: `<T>(x: T) => typeof x === 'number'`. Properly designed languages do not allow this.

Workarounds for bugs in the TS compiler will sometimes require an `as` or `any`. In this case, the workaround should be small and generic, separated into its own file, and annotated with a link to the corresponding TypeScript issue.

For example, `["a", "b"].includes(x)` doesn't narrow `x` to `'a' | 'b'`. Instead of multiple `x as ('a' | 'b')` over the whole codebase, we can define a wrapper once in `util.ts`, thoroughly test and review it, and keep it in containment this way.

```typescript
// `extends string` is usually a bad idea, but `key is K` is an even worse idea
export const includes = <const K extends string>(
  keys: readonly K[],
  key: string,
): key is K => {
  // we have to do this, otherwise, the next line will complain that `key` isn't `K`
  const keys1: readonly string[] = keys;
  return keys1.includes(key);
};
```

### Don't use mutability unless required

- (`@less-unsound/no-let`) **Don't use `let`**. Most likely it should be a separate function where each assignment is a `return`.
- (`@less-unsound/no-var`) **Never use `var`**. They're hoisted up to the function or module scope. `for (var i = 0; i < n; ++i) a.push(() => i)` creates an array of functions referencing the same value of `i === n`.
- (`@less-unsound/no-let`) **Never use `let` in tests**. The `jest` execution order is hard to understand and will most likely lead to flaky tests.
- (`@less-unsound/no-let`) **Never use `let` global variables**. These break tree-shaking, make code untestable and make behavior dependent on module initialization order.
- (`@less-unsound/no-param-assign`) **Don't assign to function arguments** `(x) => { x = 1; }`
- (`@less-unsound/no-for-let`) **Don't use `for (let ...)` loops**. Prefer built-in array methods.
- (`@less-unsound/require-readonly-object-fields`) **All object fields must be `readonly`**: `{ readonly foo: string }`.
- (`@less-unsound/require-readonly-object-fields`) **Tag fields on tagged unions have to be readonly**. By assigning into a tag field of an `A | B` union, we can narrow it to an `A` type while it will have `B` (or some arbitrary combination of `A` and `B`) at runtime.
- (`@less-unsound/require-readonly-array`) **Arrays should be readonly**: `readonly string[]`
- (`@less-unsound/require-readonly-tuple`) **Tuples should be readonly**: `readonly [string, number]`
- (`@less-unsound/require-readonly-collections`) **`Set` and `Map` should be readonly**: `env: ReadonlyMap<string, Type>`
- (`@less-unsound/no-accidental-mutation`) **Clone arrays before `.sort()`, `.reverse()`, `.splice()`**: `[...arr].sort()`
- **Prefer freezing highly reused objects** with `Object.freeze`.
- **Avoid the `void` type.** Do not replace `void` with `undefined` where it's actually required.

### Don't use untagged unions

- (`@less-unsound/no-untagged-object-union`) **Don't use untagged non-literal unions** `{ a: 1 } | { b: 2 }`. These will require an `in`-condition for narrowing to select either of the branches.
- (`@less-unsound/no-in-operator`) **Don't use `in`**. TypeScript has no distinction between open and closed object types. There might be no field in an object type, but there will be one at runtime. Narrowing for `in` operators is also buggy in other ways and doesn't correctly apply to either of its arguments.

### Don't use JS object "features"

- (`@less-unsound/no-optional-property`) **Don't use optional fields** `foo?: Bar`. Every `?` doubles the number of cases that should be tested. Eventually, some combination of non-defined and undefined fields will be non-semantic. Prefer at least an explicit `foo: Bar | undefined`, or better, create a type with a descriptive name to make it a tagged union.
- (`@less-unsound/no-optional-property`) _**Don't use optional fields**_. In JS, there is a distinction between a field that is not defined and a field that is `undefined` (sic). `'a' in {} === false`, `'a' in { a: undefined } === true`. TypeScript doesn't handle this properly in its type system.
- (`@less-unsound/no-proxy-reflect`) **Don't use `Proxy` and `Reflect`**. These break the type safety, are incorrectly handled in debuggers, and lead to unexpected heisenbugs.
- (`@less-unsound/no-getter-setter`) **Don't use `get` and `set`**. See `Proxy` above. Use explicit `getFoo` and `setFoo` functions or avoid mutable state.
- (`@less-unsound/no-object-spread`) **Don't use `...` with objects**. It will require intersection types or inheritance to type. Prefer aggregation: `{ ...a, b }` → `{ a, b }`.
- (`@less-unsound/no-inheritance`) **Don't use `interface ... extends`**. There is no way to distinguish objects supporting parent and child interfaces at runtime safely.
  - Except where it's required to untie type recursion. For example `type Foo = A<Foo>` would only work as `interface Foo extends A<Foo> {}`
- (`@less-unsound/no-object-as-map`) **Don't use objects as `Map`s**. Objects have a set of quirks: numeric keys get listed before string keys, key order is not guaranteed, keys can be inherited from `Object.prototype`, and the `__proto__` key can be used for prototype pollution exploits. Unless a high performance of hashmap is needed, or an object is statically defined, use `Map`.

### Don't use JS function "features"

- (`@less-unsound/no-optional-parameter`) **Don't use optional parameters** `(x?: number) => {}`. TypeScript has a quirk that allows passing the function with fewer arguments to a parameter list that requires more. Eventually, this leads to passing unexpected values to optional parameters. Prefer decomposing the function into two, where one takes a full set of parameters, and the other one is a simpler version that takes less.
- (`@less-unsound/no-default-parameter`) **Don't use default parameters** `(x = 1) => {}`. See the reasoning above.
- (`@less-unsound/no-rest-parameter`) **Don't use `...rest` parameters**. TypeScript doesn't have "mapped tuple types", so typing these will be problematic. In most cases, passing an array would suffice and would only take two more characters to type.
- (`@less-unsound/no-arguments-object`) **Don't use `arguments`**. This is a worse version of `...rest` that isn't even an array.
- **Don't pass functions directly** to built-in functions `.map(foo)`. A good example of why this is a bad idea: `["10", "10", "10"].map(parseInt)`. Prefer `.map(x => foo(x))`.

### Don't use OOP

- (`@less-unsound/no-inheritance`) **Don't use inheritance**. Overriding is allowed in JS, but Liskov substitution is not guaranteed.
- (`@less-unsound/no-class`) **Don't use `class`**. In TS `private` is only a type system feature, and all the private fields are globally accessible at runtime. Worse, created objects have part of their description in `prototype`, and can't be worked with as regular objects. If a class is converted to a regular function, all the fields are correctly private; accessing them requires no `this`. prefix, and in most frequent cases, only one exposed method can be returned directly. Also methods don't store a reference to `this` in their closure and take it from object _syntactically_, i.e., `x.f()` would use `x` as `this`. It means `const { f } = x; f();` will be a runtime error, and TypeScript would emit no error here at compile time.

### Don't use funny types

- (`@less-unsound/no-conditional-type`) **Don't use conditional types**. These lack any theory behind them and were meant to type legacy JS code.
- (`@less-unsound/no-utility-type`) **Don't use `Omit,` `Pick,` `Exclude,` and `Extract`**. These are conditional types in disguise.
- (`@less-unsound/no-mapped-object-type`) **Don't use mapped object types** `{ [K in keyof T]: ... }`. These lack any theory behind them, don't have the introducing syntax, and are buggy.
- (`@less-unsound/no-indexed-access-type`) **Don't use index types** `T["foo"]`. They disregard variance at their use site and most likely will pin types in another library/module with both lower and upper bounds; thus, they're very detrimental to modularity. Most likely, the type of the `foo` field should be defined separately.
- (`@less-unsound/no-indexed-object-type`) **Don't use indexed types** `{ [k: string]: number }`. It's `Record<string, number>`. The only valid case is to avoid type recursion quirks in TS: `type Json = null | boolean | number | string | Json[] | { [k: string]: Json }` would emit an error with `Record<string, Json>`
- (`@less-unsound/no-generic-parameter-bounds`) **Don't define bounds on generic parameters** `<T extends (foo: number) => string>`. Type inference is broken here and, in many cases, will force TS to infer the type of bound instead of the expected type.
- (`@less-unsound/no-intersection-type`) **Don't use intersection types** `A & B`. They are so broken it's hard even to count them as intersection types.
- (`@less-unsound/no-broad-types`) **Don't use `Object,` `object,` `{},` `Function`**. There's barely a case when common supertypes of objects and functions are even needed.

### Don't use arcane language "features"

- (`@less-unsound/no-export-default`) **Don't use `export default`**. It breaks IDE features such as renaming and also has complex semantics.
- (`@less-unsound/no-while`) **Don't use `while`** loops. Every iteration must have at least an explicit "fuel" check. `while` _always_ eventually leads to infinite loops.
- (`@less-unsound/no-for-in`) **Don't use `for (... in ...)`**. It requires a `hasOwnProperty` check. Prefer `Object.entries`, `Object.keys`, or `Object.values`.
- (`@less-unsound/no-object-stringification-hook`) **Don't define `toString` and `toJSON`** on objects. These obfuscate results of `console.log`, making objects different depending on how they're logged (`util.inspect` wouldn't use them).
- (`@less-unsound/no-json-static-method`) **Don't use `JSON.parse` and `JSON.stringify`** without `zod`. Both functions have very broken types: `JSON.stringify(undefined)`.

### Don't use structured `string`s

If a string has some structure to it, other than being just "literally any string", it's not just a string.

- **Don't use structured strings**. Parse URL with `new URL()`, produce AST with `@babel/types`.
- (`@less-unsound/no-regular-expression`) **Don't use regular expressions**. The only available engine is worst-case exponential, is different between user-agents and their versions. Regexps are extremely brittle.

### Other considerations

- (`@less-unsound/no-switch`) **Avoid unnecessary switch**. Switch statements require extra considerations for unexpected passthrough, are bulky, and take an extra function to make exhaustive checks work. Unless `switch` can be rationalized, prefer `makeVisitor` from `src/utils/tricks.ts`.
- (`@less-unsound/no-bigint`) **Avoid unnecessary bigint**. We have to work with `bigint` because TVM supports integers of 257-bit length, but in the rest of the code, `bigint` would only cause issues with debugging it.
- (`@less-unsound/require-string-template-expression`) **Beware of `${}`** in template strings. Any inlining succeeds, and there won't be any compile-time errors even if it's a function `${(x: number) => x}`.
- (`@less-unsound/no-null`) **Avoid `null`**. `typeof null === 'object'`, and there is `undefined` anyway.
- (`@less-unsound/no-try-catch`) **Avoid exceptions**. Exceptions are untyped. Pass error continuations explicitly `(onFooError: () => T) => T`. An example can be found in `src/grammar/parser-error.ts`.
- (`@less-unsound/no-tuple`) **Avoid tuples**. TS gives them minimal distinction from arrays, and the type system is broken around them. Occasionally, for performance reasons, tuples might be a better option than objects.
- (`@less-unsound/no-enum`) **Avoid `enum`**. It's equivalent to unions since 5.0, except generates boilerplate JS code. A version that doesn't generate extraneous code, `const enum`, is not properly supported by `babel`.
- **Avoid iterators**. They cannot be typed safely unless fixed in JS standard. Prefer generators. Prefer iterating with `for (... of ...)`.
- **Use opaque types**. If a `string` has more structure to it than "absolutely arbitrary string, even empty", it must be converted into an opaque or branded type. Same with `number`s. If there are objects that have more structure to them than merely listed in the type, that structure must be ensured in a constructor, object must be `Object.freeze`d, and must get an extra `unique symbol` property to prevent creating it otherwise. If opaque/branded types are passed over serialization/RPC boundary, there must be schema constructors for them that do the same kind of checks.
- **Avoid raw booleans**. If there is a boolean parameter or field, sometimes it might not be obvious what does it mean. Prefer `'foo' | 'bar'` if they don't look like `'foo' | 'not-foo'` as the result.

## Naming

- (`@less-unsound/require-boolean-prefix`) Boolean variables and fields must start with `is`, `are`, `was`, `were`, `has`, `have`, `can`, `may`, `should`, `must`, `will`, `would`, `did`, `does`, `do`, `needs`, `need`, `requires`, `supports`, `allows`, `contains`, `includes`, `matches`, or `exists`.
- (`@less-unsound/require-function-verb`) Names of variables that store a function must start with a verb, that store an object, string, number - with a noun.
- Event handlers must start with `on*`.
- (`@less-unsound/require-identifier-case`) All names must be in `camelCase`, except for React components and type-like values (for example, zod schema) that must be in `PascalCase`.

## Architecture

- Do not mix things. A single file must serve a single purpose. Ask yourself "does it fit here?" For example, if there are helpers to convert into camelCase in a code generator, they do not belong there, because it generates code, and working with strings is a more abstract low-level aspect. Split such things into a separate file.
- Always think about the app as if it was made of bricks. Part of an app must correspond to contained self-sufficient fragment. Brick being "on top of other bricks" would mean there are imports from another fragment. Every brick must serve a very clean purpose that can easily be verbalized.
- Well-architected parts of an application only `export` one (or sometimes few) function and type(s) for its return value. All of these functions are used by the parts that build on top of it. Neither of internal functions or types are exposed.
- Good code obeys locality principle: a single semantic change involves files that are close to each other on the filesystem, and declarations that are close to each other in the single file.
- Good code is immutable: if it's implemented well and doesn't have unnecessary detail, there will be no need to change it.
- Good code is short: real-life systems do not involve 8000 lines of detail; if that happens it's very likely just accidental complexity. You must take time to simplify the code as much as possible, and reuse as much common structure as possible, so that it stays short.
- Good code is generic. Polymorphic/generic code obeys parametricity: it proves that for all values it works the same. In real world, scenarios when nested constructors have to be explored, or "what happens if we put X into Y" problems are almost always a sign that there must be something generic to ensure this kind of interplay between (likely) unrelated things just doesn't happen.
- Good code is based in research. Do not invent things that were invented before, prefer copying known-to-be-good solutions from scientific literature. Do not consider software engineering (i.e. libraries) good: most likely they weren't even peer-reviewed.

## Requirements

- Every file must have a JSDoc on top that tells what it implements and how, in a strategic sense. It must be clear from that description, what definitions are expected in that file, and what edits are allowed to make.

## Documentation

- A file might be tagged as locked, by starting that comment with "LOCKED! Do not edit". This means the file is finalized, and if you need to edit it, you likely don't know what you're doing. If you're sure it must be edited, ask to edit it, prepare a good explanation.
- A file might be tagged as generated, by starting it with "GENERATED! Do not edit." comment. In that case you absolutely must not edit the file, and edit the generator instead. The only valid case when such file might be edited is if there is a problem with bootstrapping, i.e. the file is used in implementation of its own generator. Then you kinda know what you're doing anyway.
- Every function, type and field must have a short comment that explains what is it for.
- Comments in code must not be at the end of the line with some code in it, i.e. never `foo(); // this does foo`. Put comments in a line before the code.

## Filesystem

- (`@less-unsound/require-kebab-case-filename`) All filenames must be in kebab-case.
- Names of files must be as short as possible.
- Linked files have to have same names: `foo.tsx` and `foo.css`
- Browser and Node.js code must have separate `tsconfig`s and be in different folders. For example, in frontend packages build scripts must be in `scripts/`, frontend in `src/`. In backend packages Node code must be in `src/`, and occasional browser code in `runtime/`.

## Node.js

- Never use `*Sync` fs methods.
- Run CPU-heavy tasks in separate workers.
- Prefer async generator API when working with streams.

## package.json

- Every module must have a script `check` that runs all scripts with names that match `"check": "pnpm run --parallel --aggregate-output --reporter=append-only \"/^check:.*/\""`
- `check:test` script must run tests.
- `check:lint` script must run eslint.
- `check:knip` script must run knip.
- `check:types` script must run TypeScript in no-emit mode.
- `check:spell` script must run cspell from npm.
- `check:links` script must run a link checker.
- There must be a `fix` script and corresponding `fix:...` scripts for the rest of the checks, that autofix possible errors.
- Every module must have a `start` script that runs its dev server.
- Packages must be independent, not import anything from other modules with relative paths, not call scripts from other packages except by using their `"bin"`. Linting, typechecking etc. are separate between packages, and common settings must be shared through common package with configs.
- All dependencies and devDependencies that can potentially be used by several packages in the monorepo must be imported with `"catalog:"` version. Don't forget to update `pnpm-workspace.yaml`.
- Don't forget to put into devDependencies `@types/node` in all packages that use Node's modules.
- All scripts must be executable on Linux, MacOS and Windows. Use `cross-env` to pass env variables if needed.
- Do not pass env variables into executables that we have code control of.
- Prefer TypeScript libraries. Avoid native libraries.
- Do not install packages to root `package.json` of the monorepo.
- Do not add scripts to `package.json` except if absolutely needed. For example, being able to run `pnpm start` for the main package in a repo is such a need. Pretty much nothing else is.
- Do not use sed, awk, perl, python, bash, zsh, sh for scripting. Only TypeScript is allowed for scripting. If you have to use *sh, use a minimal wrapper around TypeScript code that implements the logic.

## React

- Never use `dangerouslySetInnerHTML`.
- Every component must be defined with `export const Foo: FC<FooProps> = ...`
- Props must be defined on top of the component.
- (`@less-unsound/no-export-default`) `export default` is banned.
- `React` must not be imported as namespace, i.e. `React.useCallback()` must never appear in code, as well as `React.FC`. Use exact imports: `import { type FC, useCallback } from 'react';`
- Every event handler must be wrapper in `useCallback`
- Event handlers in props must not know anything about DOM. Do not add event handlers with full event through props. Correct: `onClick: () => void; onChange: (value: string) => void`. Put all required conversions into `useCallback`.
- Type of `useCallback` must be set directly: `useCallback<ChangeEventHandler<HTMLInputElement>>(...)`. Do not set the type on its argument.
- There must be no `setState` calls directly in `useEffect` function or in the body of the component, as it might lead to circular updates. `setState`s might be called in callbacks and async functions nested inside of the `useEffect`.
- Every `setTimeout`, `setInterval`, `fetch` etc that happens in `useEffect` must have a corresponding cancelling method call in the return function of `useEffect`.
- Do not subscribe to values that do not change the appearance of the component. If there are such values, it's likely they either must be a `useRef`, or that you must extract that value from the event handler that needs them.
- Do not use `&&` and `||` with JSX. Prefer ternary operator `?:`. Otherwise you might render a `0`.
- Do not use `useContext`. Props drilling is not a problem, lack of type safety when using context is.
- Do not use `useImperativeHandle`. React is a view library.
- Do not store rapidly changing values in `useState` or `useReducer`. React is slow at reconciliation. For mouse effects, you likely need to use drag and drop DOM API, otherwise you better off changing CSS directly with DOM functions in that event handler.

## Zod

- (`@less-unsound/no-json-static-method`) Always use `zod` or equivalent schema library in every case there is an `unknown`: results of `JSON.parse`, messages sent from `postMessage`, JSONs stored in localstorage, JSONs in history objects (the part of location that is not displayed in the URL), for reading configs from files (such as `package.json`), `process.env` etc.
- There always must be an RPC layer when we're working with API that exports functions from backend as regular functions, and uses a schema library inside to work with JSONs. These functions must be in a separate file, so that for the rest of the code the fact there is some JSON underneath is opaque.
- When working with databases, there must be a query/command layer that wraps individual queries into a similar function-based RPC. The rest of the code must not know of the used database system or how exactly data is stored inside of it.
- Must always have `export type Foo = { ... }`
- Must always have `export const Foo: z.ZodType<Foo> = ...`
- `type` and `const` must be defined next to each other
- No nested object or unions, i.e. if there is a `z.object`, every nested `z.object` or union goes into a separate type
- Disjoint unions (between objects) must have every branch defined as a separate type.
- (`@less-unsound/require-disjoint-union`) All unions must be disjoint or string literal unions.

## Testing

- Files must be named `*.test.ts` and be next to a file with the same name. Tests must `expect` only 1 thing, so that the reason of failure is obvious from the test name, and doesn't require reading its source. If some preconditions have to be checked for test to proceed (i.e. narrow a disjoint union type that is known to contain a certain branch), an `assert` must be used.

## Code generation

- Always use AST constructors from `typescript`. Never use code concatenation

## Target

- Frontend is built to work in 99% of the browsers. No language/DOM features should be used that cannot be polyfilled

## Haskell

- Prefer built-in recursion patterns: `map`, `foldl`, `iterate`, `takeWhile`, `traverse`, `sequence`, `mapM` etc. Do not use `fix`. Do not use recursion unless recursion is non-primitive. Double check your code not to use recursion that can be represented by a standard recursion combinator.
- Use of `Monad` is discouraged where `Applicative` is enough. Do not use `do`-notation where `<$> <*>` is enough.
- When you use `Applicative`, make sure it reads as function calls: `f <$ x`, `f <$> x <*> y`, `f <*> x`. Do not invert order of arguments for nothing.
- Avoid functions that are not total. They are a sign that architecture of the code is very bad. Functions that must not be used: `head`, `tail`, `arr ! idx`, `fromJust` etc.
- Applicative syntax must be preferred over do-notation unless there are explicitly monadic features involved.
- Use of `case..of` is banned. Do NOT use `case..of`. Use pattern matching.
- No point-free or other kinds of golfing. Code must be as short as possible but without loss of readability.
- Avoid unnecessary line breaks. If the line is long, maybe a part of it should go into a separate variable.
- Do not use language extensions unless allowed. Target Haskell 2010. All the uses of Haskell in this repo involve prototyping and rewriting in other programming languages. Advanced Haskell extensions do not map to other programming languages.
- Do not use lambdas unless necessary. Prefer named functions. Only low-level short lambdas are allowed where their meaning is clear from the context and usually just for technical reasons: `map (\x -> f x (g x))`.
- Stay type-neutral: do not add back types if they were removed. There is no requirement to always have types on top level.
- Do not group types for several definitions: `f, g :: T` is not allowed
- Do not use `let`. Prefer `where`.
- Formatting of `where` clauses must be like this:

  ```haskell
  foo = bar where
      foo = bar
  ```
- Never call constructors like this: `Foo { bar = 1, baz = "" }`. Use `Foo 1 ""`. This does not apply to field update syntax.

## Other

- (`@less-unsound/no-undefined-type`) Do not use `T | undefined`. Use `Option` for that.
- Do not introduce shims for no reason. No `const foo = bar;` just because things were renamed, no `const foo = () => fooByKind()`.
- Do not use long names for variables and functions. Keep names semantic and clear, but do not try to put the whole history into them. If there are more than 2 words in the name, something is very likely wrong there.
- Do not nest ternaries. Most of the time it means you need to use a matcher function.
- Do not create `x => f(x)` functions unless really needed (for example, if `f` is defined below in the file, and there is no way to sort the file due to mutual recursion).
- (`@less-unsound/require-return-type`) If a function returns a function, do not write out return type on the outer function. If several functions form a group of similar things, see what's different between them, and make a `type Foo<T> = (...) => ...` where `T` are the thing that is different between those functions.
- Definitions must be topologically sorted, so that the number of definitions that require explicit type annotation is minimized.
- For types that have matchers generated, use them instead of `.$`. Call to matcher must happen on top level of the file, so that the whole matcher is not recreated for every single visited union. Sometimes you will have matcher calls not on a top level, for example, when you're creating factories. In either case, there won't be `Matcher({ ... })(node)` code involved. Do not use matchers if there is a single option you need to check for.
- Very likely matchers must use named functions in their algebra object: `Matcher({ foo: doFoo, bar: doBar })`.
- (`@less-unsound/no-import-type`) Do not use `import()` in types unless necessary. Imports go into the header of the file.
- If `import {}` becomes so long it's multiline, use `import * as`
- (`@less-unsound/require-named-union-branch`) Every branch of the union type must have its own name, i.e. `{ ... } | { ... }` is invalid, and there must be two `type Foo` for each of the branches.
- (`@less-unsound/no-import-rename`) Do not `import { Foo as Bar }` unless absolutely required. Renamed imports make it harder to debug.
- (`@less-unsound/no-reexport-outside-entrypoint`) Do not use `index.ts` files to reexport, unless it's a root `index.ts` file of some library. IDEs still don't have proper support for this, and it just adds one more file to edit on every rename.
- Never work with URLs as if they were strings. Always use `URL` class.
- (`@less-unsound/no-regular-expression`) Never use regular expressions, unless they're wrapped in a separate function and exported from a separate module. For example, if there's a need to check that string is in camel case, define a separate function `isCamelCase` and put it into a separate `string.ts` file with such functions. Always test regular expressions for edge cases.
