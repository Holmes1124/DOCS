# Redux原理

# ｜什么是Flux

Flux 是一种"单向数据流"架构：数据只能沿 View触发Action → Dispatcher → Store → View 一个方向流动，不允许 View 直接改数据

- Dispatcher派发器
- Store数据层，存储数据和处理数据，中央调度器，接收action广播状态变化
- View 视图
- Action 动作，描述状态变化的普通对象

redux是Flux架构的一种实现

# ｜Flux可以有多个store(每个只负责一部分数据)，Redux只有一个store

# ｜redux实现

```ts
/* counterReducer文件： counter 自己的 state 和 reducer 写在一起*/
// ActionType也可以拆分
import ActionType from './actionTypes/counter'

let initState = {
  count: 0,
};
function counterReducer(state, action) {
  /*注意：如果 state 没有初始值，那就给他初始值！！*/
  if (!state) {
    state = initState;
  }
  switch (action.type) {
    case ActionType.INCREMENT:
      return {
        count: state.count + 1,
      };
    default:
      return state;
  }
}

/** combineReducers 文件 实现*/
function combineReducers(reducers) {
  /* reducerKeys = ['counter', 'info']*/
  const reducerKeys = Object.keys(reducers);
  /*返回合并后的新的reducer函数*/
  return function combination(state = {}, action) {
    /*生成的新的state*/
    const nextState = {};
    /*遍历执行所有的reducers，整合成为一个新的state*/
    for (let i = 0; i < reducerKeys.length; i++) {
      const key = reducerKeys[i];
      const reducer = reducers[key];
      /*之前的 key 的 state*/
      const previousStateForKey = state[key];
      /*执行 分 reducer，获得新的state*/
      const nextStateForKey = reducer(previousStateForKey, action);
      nextState[key] = nextStateForKey;
    }
    return nextState;
  };
}

/** createStore 实现**/
const createStore = function (reducer, initState) {
  let state = initState;
  let listeners = [];
  function subscribe(listener) {
    listeners.push(listener);
    const unsubscribe = () => {
      const index = listeners.indexOf(listener);
      if (index !== -1) {
        listeners.splice(index, 1);
      }
    }
    // 返回取消订阅的函数
    return unsubscribe;
  }
  function dispatch(action) {
    state = reducer(state, action);
    for (let i = 0; i < listeners.length; i++) {
      const listener = listeners[i];
      listener();
    }
  }
  function getState() {
    return state;
  }
  /* 注意！！！只修改了这里，用一个不匹配任何计划的 type，来获取初始值 */
  dispatch({ type: Symbol() })
  return {
    subscribe,
    dispatch,
    getState
  }
}


/* 业务调用文件 */
import createStore from ./createStore
import counterReducer from ./counterReducer

const reducers = combineReducers({
  counterReducer
})
const store = creatSote(reducers)
```

# ｜redux中间件实现，提供分类处理action的机制

洋葱模型
action -> 中间件1 -> 中间件2 -> reducer -> 新状态 -> 中间件2 -> 中间价1

本质是重写store.dispatch

```ts
/*阶段1*/
const store = createStore(reducer);
const next = store.dispatch;
/*重写了store.dispatch*/
store.dispatch = (action) => {
  console.log("this state", store.getState());
  console.log("action", action);
  next(action);
  console.log("next state", store.getState());
};

/*阶段2-middleware组合*/
type TNext = (action:string) => void // dispatch函数或者middleware()返回的结果
type MiddleWare = (next: TNext) => (action:string) => void

const store = createStore(reducer);
const next = store.dispatch;
const loggerMiddleware = (next) => (action) => {
  console.log('this state', store.getState());
  console.log('action', action);
  next(action);
  console.log('next state', store.getState());
}
const exceptionMiddleware = (next) => (action) => {
  try {
    next(action);
  } catch (err) {
    console.error('错误报告: ', err)
  }
}
store.dispatch = exceptionMiddleware(loggerMiddleware(next));

/*阶段3-每个middleware要拆分单独的文件，但内部又要用到store*/
type MiddleWare = Store => next => action => void
// logger middlerware.js
const loggerMiddleware = (store) => (next) => (action) => {
  console.log('this state', store.getState());
  console.log('action', action);
  next(action);
  console.log('next state', store.getState());
}
// exceptionMiddleware.js
const exceptionMiddleware = (store) => (next) => (action) => {
  try {
    next(action);
  } catch (err) {
    console.error('错误报告: ', err)
  }
}
// 主文件
const logger = loggerMiddleware(store);
const exception = exceptionMiddleware(store);
store.dispatch = exception(logger(next));

/*阶段4: applyMiddleware*/
const newCreateStore = applyMiddleware(...middlewares)(createStore);
const store = newCreateStore(reducer);

const applyMiddleware = function (...middlewares) {
  /*返回一个重写createStore的方法*/
  return function rewriteCreateStoreFunc(oldCreateStore) {
     /*返回重写后新的 createStore*/
    return function newCreateStore(reducer, initState) {
      /*1\. 生成store*/
      const store = oldCreateStore(reducer, initState);
      /* const chain = [exception, time, logger]*/
      const chain = middlewares.map(middleware => middleware(store));
      let next = store.dispatch;
      /* 实现 exception(time((logger(dispatch))))*/
      chain.reverse().map(middleware => {
        next = middleware(next);
      });
      /*2\. 重写 dispatch*/
      store.dispatch = next;
      return store;
    }
  }
}

/**换成compose写法 **/
export default function compose(...funcs) {
  if (funcs.length === 1) {
    return funcs[0]
  }
  return funcs.reduce((a, b) => (...args) => a(b(...args)))
}
dispatch = compose(...chain)(store.dispatch)


/*createStore真实用法*/
const rewriteCreateStoreFunc = applyMiddleware(...middlewares)
const createStore = (reducer, initState, rewriteCreateStoreFunc) => {
    /*如果有 rewriteCreateStoreFunc，那就采用新的 createStore */
    if(rewriteCreateStoreFunc){
       const newCreateStore =  rewriteCreateStoreFunc(createStore);
       return newCreateStore(reducer, initState);
    }
    /*否则按照正常的流程走*/
    ...
}
const store = createStore(reducer, initState, rewriteCreateStoreFunc);

```

# ｜redux-thunk

```ts
const thunk = ({ getState, dispatch }) => (next) => (action) => {
  // 关键：如果 action 是函数，把控制权交给它，不再往下传
  if (typeof action === 'function') {
    return action(dispatch, getState);
  }
  return next(action);
};

// 使用
const  fetchUData = async (dispatch, getState) =>{
    const data = await = fetchData();
    dispatch({ type: 'LOADED', data })
}

dispatch(fetchUData)
```

# ｜redux-sage实现原理

使用generator函数处理副作用, 通过一个个saga任务来处理异步函数
Sage是Generator函数，用于组织执行异步操作
Effect是saga中的基本单位，描述副作用的纯对象
Saga Middleware 监听action，执行对应的Saga generator函数, 调用put call等操作 , 调用方法或者更改store state等

# ｜常用Effect创建器

take put call fork, select

```ts
import { call, put, takeEvery } from "redux-saga/effects";

// Worker Saga
function* fetchUser(action) {
  try {
    const user = yield call(api.fetchUser, action.payload.userId);
    yield put({ type: "FETCH_USER_SUCCESS", payload: user });
  } catch (error) {
    yield put({ type: "FETCH_USER_ERROR", error: error.message });
  }
}
```

# ｜React状态管理核心精髓

(Context API , Redux, Mobox, Zustand, dva)

- 单一数据源
- 状态只读
- 纯函数更新

# ｜React contextType ｜ Consumer ｜ useContext

类组件订阅react context，通过this.context访问

```ts
// 使用 contextType
class MyClass extends React.Component {
  static contextType = MyContext;
  render() {
    const value = this.context;
    return <div>{value}</div>;
  }
}

// 使用 Consumer
class MyClass extends React.Component {
  render() {
    return (
      <MyContext.Consumer>
        {value => <div>{value}</div>}
      </MyContext.Consumer>
    );
  }
}

```

# ｜为什么不推荐优先使用Context API

1. 重渲染，使用了context的组件都会更新渲染，即使只用了部分数据
2. 更新会绕过shuldComponentUpdate, React.memo
   拆分Context

# ｜redux和vuex区别

相同：

1. 都基于Flux架构
2. 单一数据源
3. 单向数据流
4. 集中状态管理
5. 可预测
   区别：
   vuex与vue强绑定
   vuex通过mutations更改状态（直接修改状态），redux纯函数不可变性

```ts
const store = new Vuex.Store({
  state: {
    count: 0,
  },
  mutations: {
    INCREMENT(state) {
      state.count++;
    },
    DECREMENT(state) {
      state.count--;
    },
  },
});
```

# ｜react-redux

```ts
import React from "react";

const StoreContext = React.createContext(null);

function Provider({ store, children }) {
  return (
    <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
  );
}

function useDispatch() {
  const store = React.useContext(StoreContext);
  return store.dispatch;
}

function useSelector(selector) {
  const store = React.useContext(StoreContext);

  const [selectedState, setSelectedState] = React.useState(() =>
    selector(store.getState()),
  );

  React.useEffect(() => {
    const checkForUpdates = () => {
      const newSelectedState = selector(store.getState());
      // 用setState更新, 加浅比较比对看是否更新
      setSelectedState(newSelectedState);
    };

    const unsubscribe = store.subscribe(checkForUpdates);

    // 处理订阅建立期间可能发生的状态变化
    checkForUpdates();

    return unsubscribe;
  }, [store, selector]);

  return selectedState;
}

// react 18使用 useSyncExternalStore
import { useState, useEffect } from 'react';
function useSyncExternalStore(subscribe, getSnapshot) {
  const [snapshot, setSnapshot] = useState(
    () => getSnapshot()
  );
  useEffect(() => {
    function checkForUpdates() {
      const nextSnapshot = getSnapshot();
      setSnapshot(previousSnapshot => {
        return Object.is(previousSnapshot, nextSnapshot)
          ? previousSnapshot
          : nextSnapshot;
      });
    }
    // 先订阅
    const unsubscribe = subscribe(checkForUpdates);
    // 再检查一次，避免订阅建立前漏掉更新
    checkForUpdates();
    return unsubscribe;
  }, [subscribe, getSnapshot]);

  return snapshot;
}

function useSelector(selector) {
  const store = React.useContext(StoreContext);
  const state = React.useSyncExternalStore(
    store.subscribe,
    store.getState,
    store.getState,
  );
  return selector(state);
}

// 使用
function Root() {
  const store = createStore(reducer);
  return (
    <Provider store={store}>
      <App />
    </Provider>
  );
}

function App() {
  const dispatch = useDispatch();
  const count = useSelector((state) => state.count);
  return <div>{count}</div>;
}

```
