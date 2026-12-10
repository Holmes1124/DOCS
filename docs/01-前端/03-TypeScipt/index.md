# TypeScript简介

## 常用类型

基础类型：`string`、`number`、`boolean`、`null`、`undefined`、`symbol`、`bigint`

```ts
let title: string = "ts";
let count: number = 1;
let ok: boolean = true;
let empty: null = null;
let missing: undefined = undefined;
let id: symbol = Symbol("id");
let big: bigint = 10n;
```

数组、元组、枚举、对象：

```ts
let nums: number[] = [1, 2, 3];
let names: Array<string> = ["a", "b"];

// 元组：长度和每一项类型都固定
let pair: [string, number] = ["x", 1];

// 数字枚举未写值时，从上一成员 +1
enum Color {
  Red = 1,
  Green, // 2
  Blue, // 3
}
let color: Color = Color.Green;

let user: { name: string; age: number } = { name: "a", age: 1 };
```

特殊类型：

| 类型      | 含义                                                         |
| --------- | ------------------------------------------------------------ |
| `any`     | 关闭类型检查，可以随便读写                                   |
| `unknown` | 未知类型。先收窄，才能继续操作                               |
| `never`   | 不会有返回值：抛错，或死循环。也表示收窄后剩下的空类型       |
| `void`    | 函数没有可用返回值。可以不 return，也可以 `return undefined` |

```ts
let loose: any = 1;
loose.foo.bar; // any 不做检查

let input: unknown = 1;
// input.toFixed(); // 错误：unknown 必须先判断
if (typeof input === "number") {
  input.toFixed();
}

function fail(message: string): never {
  throw new Error(message);
}

function infiniteLoop(): never {
  while (true) {}
}

function log(message: string): void {
  console.log(message);
}
```

`object`、`Object`、`{}`：

| 写法           | 能赋什么                                                | 赋值之后                                            |
| -------------- | ------------------------------------------------------- | --------------------------------------------------- |
| `object`       | 非原始类型：对象、数组、函数                            | 不能当具体对象用，需要再收窄                        |
| `Object`       | 除 `null`、`undefined` 外的值，基础类型会按装箱对象处理 | 可以调用 `Object.prototype` 上的方法，如 `toString` |
| `{}`           | 除 `null`、`undefined` 外的值                           | 类型上没有成员，几乎不能访问属性                    |
| `Record<K, V>` | 一组键都是 `V` 的对象                                   | 可以按键读写                                        |

```ts
let box: object = { x: 1 };
let list: object = [1, 2];
let fn: object = () => {};
// let text: object = "hi"; // 错误：string 是原始类型

let boxed: Object = "hi";
boxed.toString();

let anything: {} = 1;
// anything.toString(); // 错误：{} 上没有声明成员

let score: Record<string, number> = { math: 90 };
```

## type 与 interface

`type` 给一个类型起别名。对象类型可以用交叉、联合，也可以被 `interface` 继承。`type` 不能声明合并。

`interface` 描述对象形状，也可以写调用签名。同名 `interface` 会声明合并。

```ts
type Id = string | number;
type Point = { x: number; y: number };
type NamedPoint = Point & { name: string };

interface Box {
  height: number;
}
interface Box {
  width: number;
}
// 合并后：{ height: number; width: number }

// type A = { height: number };
// type A = { width: number }; // 错误：type 不能重复声明
```

对象类型的 `type` 可以被继承；联合类型本身不能被 `extends` 当对象继承。

```ts
type IdFields = { id: number };
interface User extends IdFields {
  name: string;
}

type Mix = string | { id: number };
// interface Bad extends Mix {} // 错误：联合类型不能被继承
```

## 接口

可选属性用 `?`，只读属性用 `readonly`。索引签名表示数量不固定、键符合某种类型的属性。

```ts
interface Point {
  readonly x: number; // 只读，初始化后不能改
  y?: number; // 可选
}

interface StringArray {
  [index: number]: string;
}
let arr: StringArray = ["a", "b"];
```

一个接口可以同时描述函数和属性：

```ts
interface SearchFunc {
  (source: string, subString: string): boolean;
  interval: number;
}

interface Counter {
  (start: number): string;
  interval: number;
  reset(): void;
}
```

`readonly` 作用在属性上：初始化时可写，之后不能再赋值。

```ts
interface Car {
  readonly brand?: string;
}

const myCar: Car = { brand: "Honda" };
// myCar.brand = "Toyota"; // 错误：只读属性
```

## 函数类型

函数类型要写清参数和返回值。可以用接口的调用签名，也可以直接写函数类型。

```ts
interface Add {
  (a: number, b: number): number;
}
let add: Add = (x, y) => x + y;

// b 可省略；实现里用默认值
let calc: (a: number, b?: number) => number;
calc = (x, y = 10) => x + y;
```

## 类成员可见性

| 修饰符      | 能在哪里用                                             |
| ----------- | ------------------------------------------------------ |
| `public`    | 类内部、子类、实例。默认就是 public                    |
| `private`   | 仅当前类内部。子类和实例都不能访问                     |
| `protected` | 当前类和子类内部。实例上不能访问                       |
| `readonly`  | 只能在声明处或构造函数里赋值                           |
| `static`    | 挂在构造函数上。子类会继承，子类可以再声明同名静态成员 |

```ts
class Person {
  static greet() {
    return "hi";
  }
  private age: number;
  protected readonly name: string;

  constructor(age: number, name: string) {
    this.age = age;
    this.name = name;
  }
}

class Stu extends Person {
  getName() {
    return this.name; // protected，子类内部可以读
  }
  setName(n: string) {
    // this.name = n; // 错误：readonly
    return n;
  }
  getAge() {
    // return this.age; // 错误：private，子类不能访问
    return 0;
  }
}

Stu.greet();
let john = new Stu(30, "xxx");
// john.age;  // 错误：private
// john.name; // 错误：protected，实例上不能访问
```

## extends 与 implements

`extends` 用于继承：类继承类，接口继承接口或对象类型。

`implements` 用于实现：类去满足接口或对象类型的结构，可以同时实现多个。

```ts
type T = { id: number };
interface A {
  name: string;
}
interface B extends A, T {
  age: number;
}

class C {
  greet() {
    return "c";
  }
}
class D extends C {}

class F implements A, T {
  name = "f";
  id = 1;
}
```

## 泛型

泛型把类型变成参数。函数、接口、类都可以带类型参数。`T extends ...` 用来限制能传入的类型。`<T = string>` 给类型参数默认值。

```ts
function identity<T>(arg: T): T {
  return arg;
}
let output = identity<string>("myString");
let output2 = identity(1); // T 推断为 number

interface Container<T> {
  value: T;
}
let stringContainer: Container<string> = { value: "Hello, TypeScript" };

interface GenericIdentityFn<T> {
  (arg: T): T;
}

class Stack<T> {
  private items: T[] = [];
  push(item: T): void {
    this.items.push(item);
  }
}
let stringStack = new Stack<string>();
stringStack.push("a");

class GenericQueue<T> {
  private data: T[] = [];
  push(item: T) {
    this.data.push(item);
  }
}
```

约束：传入的类型必须具备 `length`。

```ts
interface Lengthwise {
  length: number;
}

function logLength<T extends Lengthwise>(arg: T): T {
  console.log(arg.length);
  return arg;
}

logLength([1, 2, 3]); // 3
logLength("abc"); // 3
// logLength(42); // 错误：number 没有 length
```

默认类型参数：

```ts
type List<T = string> = T[];
let texts: List = ["1"]; // T 默认 string
let flags: List<boolean> = [true];
```

## 条件类型

`T extends U ? X : Y`：`T` 能赋给 `U` 时结果是 `X`，否则是 `Y`。

裸类型参数（条件里直接写 `T`，没有包在其它类型里）遇到联合类型时会分配到每个成员上，再把结果联合起来。

```ts
type Filter<T, U> = T extends U ? never : T;
type T1 = Filter<string | number | boolean, number>;
// string | boolean
// 等价于分别计算 Filter<string> | Filter<number> | Filter<boolean>
// never 会从联合类型里消失

type Example<T> = T extends string ? "yes" : "no";
type T2 = Example<string | number>; // "yes" | "no"

// 包进元组后不再分配，整个联合一起判断
type Example2<T> = [T] extends [string] ? "yes" : "no";
type T3 = Example2<string | number>; // "no"
```

内置的 `Exclude`、`Extract` 就是这种条件类型：

```ts
type Exclude2<T, U> = T extends U ? never : T;
type Extract2<T, U> = T extends U ? T : never;

type E = Exclude<string | number | boolean, number>; // string | boolean
type X = Extract<string | number | boolean, number>; // number
```

## infer

`infer` 在条件类型里声明一个待推断的类型变量，用来从已有类型中取出某一部分。

```ts
// 取出函数返回值；T 不是函数时得到 any
type MyReturnType<T> = T extends (...args: any[]) => infer R ? R : any;
type R1 = MyReturnType<() => string>; // string
type R2 = MyReturnType<number>; // any

// 取出数组元素；不是数组则原样返回
type ElementType<T> = T extends (infer U)[] ? U : T;
type E1 = ElementType<number[]>; // number
type E2 = ElementType<string>; // string

// 递归拆到最内层元素
type DeepElementType<T> = T extends (infer U)[] ? DeepElementType<U> : T;
type D1 = DeepElementType<number[][]>; // number
type D2 = DeepElementType<number>; // number

// 取出函数第一个参数
type FunctionArgumentType<T> = T extends (arg: infer A) => any ? A : never;
type ArgumentType = FunctionArgumentType<(x: string) => void>; // string
```

## keyof、typeof、索引访问

`keyof` 取出对象类型全部键，组成联合类型。

`typeof` 有两种：类型位置的 `typeof` 取变量的静态类型；值位置的 `typeof` 是运行时类型判断（见类型守卫）。

索引访问 `T[K]` 按键取出属性类型。

```ts
interface Person {
  name: string;
  age: number;
}

type Keys = keyof Person; // "name" | "age"
type NameType = Person["name"]; // string
type ValueType = Person[keyof Person]; // string | number

let num = 4;
type N = typeof num; // number

const person = { name: "1", age: 2 };
type PersonKeys = keyof typeof person; // "name" | "age"

type KeyofAny = keyof any; // string | number | symbol
```

## 映射类型

映射类型用 `keyof` 遍历已有类型的键，生成新类型。`[P in keyof T]: T[P]` 这种同态映射会保留原来的可选和只读。

```ts
type MappedType<T> = {
  [P in keyof T]: T[P];
};

// 每个属性变成可选
type Partial2<T> = {
  [P in keyof T]?: T[P];
};

// -? 去掉可选，得到 Required
type Required2<T> = {
  [P in keyof T]-?: T[P];
};

// readonly 加在属性上
type Readonly2<T> = {
  readonly [P in keyof T]: T[P];
};

type Pick2<T, K extends keyof T> = {
  [P in K]: T[P];
};
type OnlyA = Pick2<{ a: string; b: number }, "a">; // { a: string }

type Omit2<T, K extends keyof T> = {
  [P in Exclude<keyof T, K>]: T[P];
};
type WithoutA = Omit2<{ a: string; b: number }, "a">; // { b: number }

// 标准库 Omit 是 Pick + Exclude
type Omit1<T, K extends keyof any> = Pick<T, Exclude<keyof T, K>>;

type Record2<K extends keyof any, T> = {
  [P in K]: T;
};
type Score = Record2<"math" | "eng", number>;
// { math: number; eng: number }
```

## 模板字面量类型

用字符串拼接出新的字符串字面量类型。联合类型会按每个成员展开。

```ts
type Action = "create" | "update" | "delete";
let action: Action = "create";

type EventName = `${Action}Item`;
// "createItem" | "updateItem" | "deleteItem"

type Hello = `hello ${string}`;
let hello: Hello = "hello world";
```

## 内置工具类型

### Awaited

递归解开 `Promise`，得到最终值的类型。

```ts
type A1 = Awaited<Promise<string>>; // string
type A2 = Awaited<Promise<Promise<string>>>; // string

type Unwrap<T> = T extends Promise<infer R> ? R : never;
type A3 = Unwrap<Promise<string>>; // string，只解一层
```

### NonNullable

去掉 `null` 和 `undefined`。

```ts
type NonNullable2<T> = T extends null | undefined ? never : T;

interface User {
  id: number;
  email: string | null;
}

type SafeUser = {
  [K in keyof User]: NonNullable<User[K]>;
};
// { id: number; email: string }
```

### Parameters / ConstructorParameters

`Parameters` 把函数参数收成元组。`ConstructorParameters` 对构造函数做同样的事。

```ts
type Parameters2<T extends (...args: any) => any> = T extends (
  ...args: infer P
) => any
  ? P
  : never;

function exampleFunction(a: string, b: number): void {}
type Params = Parameters<typeof exampleFunction>; // [a: string, b: number]

type ConstructorParameters2<T extends new (...args: any) => any> =
  T extends new (...args: infer P) => any ? P : never;

class Example {
  constructor(name: string, age: number) {}
}
type ExampleConstructorParams = ConstructorParameters<typeof Example>;
// [name: string, age: number]
```

### ReturnType / InstanceType

`ReturnType` 取函数返回值。`InstanceType` 取构造函数造出来的实例类型。

```ts
type ReturnType2<T extends (...args: any) => any> = T extends (
  ...args: any
) => infer R
  ? R
  : any;

type MyFunc = () => number;
type ReturnTypeOfMyFunc = ReturnType<MyFunc>; // number

type InstanceType2<T extends new (...args: any) => any> = T extends new (
  ...args: any
) => infer R
  ? R
  : any;

class Person2 {
  name: string;
  constructor(name: string) {
    this.name = name;
  }
}
type PersonInstance = InstanceType<typeof Person2>; // Person2
```

### NoInfer

`NoInfer<T>` 让这个位置不参与类型推断。类型参数从其它位置推断，这里只负责检查是否匹配。

```ts
function createStreetLight<C extends string>(
  colors: C[],
  defaultColor?: NoInfer<C>,
) {
  return defaultColor ?? colors[0];
}

createStreetLight(["red", "yellow", "green"], "red");
// createStreetLight(["red", "yellow", "green"], "blue");
// 错误："blue" 不能赋给 "red" | "yellow" | "green"
// 没有 NoInfer 时，C 会被第二个参数一起推断，"blue" 会通过
```

### ThisParameterType / OmitThisParameter / ThisType

函数参数里的 `this` 只存在于类型中，用来约束调用时的 `this`。

`ThisParameterType` 取出这个 `this` 类型。`OmitThisParameter` 得到去掉 `this` 之后的函数类型。`ThisType` 给对象字面量里的方法指定 `this`，不增加属性。

```ts
function myFunc(this: { name: string }, message: string) {
  console.log(this.name + ": " + message);
}

let obj = { name: "xx", fn: myFunc };
obj.fn("xxx"); // this 是 obj

type MyFuncThisType = ThisParameterType<typeof myFunc>; // { name: string }

interface MyObject {
  name: string;
  greet(this: MyObject, greeting: string): string;
}
type GreetFunction = OmitThisParameter<MyObject["greet"]>;
// (greeting: string) => string

let person: { name: string; greet: () => void } & ThisType<{ name: string }> = {
  name: "Alice",
  greet() {
    console.log(`Hello, my name is ${this.name}`);
  },
};
```

## 类型守卫

类型守卫在运行时判断类型，同时让该分支里的类型被收窄。

`typeof`：判断原始类型。

```ts
function pad(value: string | number) {
  if (typeof value === "string") {
    return value.padStart(4, "0"); // string
  }
  return value.toFixed(2); // number
}
```

`instanceof`：判断实例来自哪个构造函数。

```ts
class Dog {
  bark() {}
}
class Cat {
  meow() {}
}

function speak(animal: Dog | Cat) {
  if (animal instanceof Dog) {
    animal.bark();
  } else {
    animal.meow();
  }
}
```

`in`：判断对象上有没有某个属性。

```ts
interface Fish {
  swim(): void;
}
interface Bird {
  fly(): void;
}

function move(pet: Fish | Bird) {
  if ("swim" in pet) {
    pet.swim();
  } else {
    pet.fly();
  }
}
```

真值判断会排除 `null`、`undefined`、`""`、`0`、`false`。`!= null` 只排除 `null` 和 `undefined`。

```ts
function printText(x: string | null | undefined) {
  if (x) {
    x.toUpperCase(); // string，空字符串进不来
  }
  if (x != null) {
    x.toUpperCase(); // string，空字符串可以进来
  }
}
```

自定义类型守卫：返回值写成 `value is Type`。

```ts
function isString(value: unknown): value is string {
  return typeof value === "string";
}

function parse(input: unknown) {
  if (isString(input)) {
    return input.split(","); // string
  }
  return [];
}
```

`asserts` 不返回布尔值。条件不成立就抛错；调用之后，后面的代码里类型已经收窄。

```ts
function assertIsString(value: unknown): asserts value is string {
  if (typeof value !== "string") {
    throw new Error("Not a string");
  }
}

function demo(input: unknown) {
  assertIsString(input);
  input.toUpperCase(); // string
}
```
