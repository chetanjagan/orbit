/* ============================================================
   scenarios.js — the step-by-step stories the visualizer plays.
   Each step is a full snapshot of the JS runtime:
   call stack, Web APIs, microtask queue, macrotask queue,
   console output, memory (scopes/closures) and the current line.
   ============================================================ */

function build(code, script) {
  const st = { stack: [], web: [], micro: [], macro: [], out: [], mem: [], phase: 'run' };
  const steps = [];
  const h = {
    push: n => st.stack.push(n),
    pop: () => st.stack.pop(),
    out: s => st.out.push(s),
    web: s => st.web.push(s),
    unweb: s => { st.web = st.web.filter(w => !w.startsWith(s)); },
    micro: s => st.micro.push(s),
    takeMicro: () => st.micro.shift(),
    macro: s => st.macro.push(s),
    takeMacro: () => st.macro.shift(),
    mem: (name, kind, vars) => {
      const i = st.mem.findIndex(m => m.name === name);
      const box = { name, kind, vars };
      i < 0 ? st.mem.push(box) : (st.mem[i] = box);
    },
    unmem: name => { st.mem = st.mem.filter(m => m.name !== name); },
    set: (name, key, val) => {
      const box = st.mem.find(m => m.name === name);
      const v = box.vars.find(x => x[0] === key);
      v ? (v[1] = val) : box.vars.push([key, val]);
    },
    kind: (name, kind) => { st.mem.find(m => m.name === name).kind = kind; },
    phase: p => { st.phase = p; }
  };
  const S = (line, title, note, mut) => {
    if (mut) mut(h);
    steps.push(JSON.parse(JSON.stringify({ ...st, line, title, note })));
  };
  script(S);
  return { code: code.trim().split('\n'), steps };
}

const SCENARIOS = [

/* ---------------------------------------------------------- */
{
  id: 'call-stack',
  name: 'Call stack',
  blurb: 'Synchronous code: how function calls nest and unwind.',
  ...build(`
function toDeg(n) {
  return Math.abs(n).toFixed(1) + '°';
}
function formatPosition(lat, lon) {
  const a = toDeg(lat);
  const b = toDeg(lon);
  return a + ', ' + b;
}
const text = formatPosition(51.6, -0.1);
console.log(text);`, S => {
    S(1, 'Creation phase', 'Before running a single line, the engine scans the file and creates the Global Execution Context. Function declarations are stored whole (that is "hoisting"), so both functions already exist. const text exists too, but is uninitialised: touching it now would throw a ReferenceError. That gap is called the Temporal Dead Zone.', h => {
      h.push('global');
      h.mem('Global', 'global', [['toDeg', 'ƒ toDeg(n)'], ['formatPosition', 'ƒ formatPosition(lat, lon)'], ['text', '⟨uninitialised⟩']]);
    });
    S(9, 'Calling formatPosition()', 'A call creates a new execution context and pushes it on top of the call stack. Its parameters lat and lon get the values we passed. JavaScript has ONE call stack, so it can only ever run the frame on top.', h => {
      h.push('formatPosition(51.6, -0.1)');
      h.mem('formatPosition()', 'frame', [['lat', '51.6'], ['lon', '-0.1'], ['a', '⟨uninitialised⟩'], ['b', '⟨uninitialised⟩']]);
    });
    S(5, 'A call inside a call', 'formatPosition can\'t finish until toDeg returns, so a third frame goes on the stack. formatPosition is paused, waiting, exactly where it was.', h => {
      h.push('toDeg(51.6)');
      h.mem('toDeg()', 'frame', [['n', '51.6']]);
    });
    S(2, 'Built-ins use the stack too', 'Math.abs() and .toFixed() are functions as well: each is pushed and popped in a blink. toDeg builds the string "51.6°" and returns it.', h => {
      h.set('toDeg()', 'return', '"51.6°"');
    });
    S(5, 'Return = pop', 'toDeg\'s frame is popped and its local variable n is gone. The returned value lands in a, and formatPosition carries on from the exact line it paused on.', h => {
      h.pop(); h.unmem('toDeg()'); h.set('formatPosition()', 'a', '"51.6°"');
    });
    S(6, 'Same function, new frame', 'Calling toDeg again creates a brand-new frame with its own n. Frames are never reused: that is why recursion works.', h => {
      h.push('toDeg(-0.1)'); h.mem('toDeg()', 'frame', [['n', '-0.1'], ['return', '"0.1°"']]);
    });
    S(6, 'Pop again', 'Back in formatPosition, b now holds "0.1°".', h => {
      h.pop(); h.unmem('toDeg()'); h.set('formatPosition()', 'b', '"0.1°"');
    });
    S(7, 'formatPosition returns', 'The final string is built and returned. The frame is popped and lat, lon, a and b disappear with it.', h => {
      h.pop(); h.unmem('formatPosition()'); h.set('Global', 'text', '"51.6°, 0.1°"');
    });
    S(10, 'console.log', 'console.log is pushed, prints, and is popped.', h => {
      h.out('51.6°, 0.1°');
    });
    S(10, 'Script finished', 'The global code is done and the stack is empty. If a function kept calling itself forever, frames would pile up until the engine gives up with "RangeError: Maximum call stack size exceeded". That\'s a stack overflow.', h => {
      h.pop(); h.phase('idle');
    });
  })
},

/* ---------------------------------------------------------- */
{
  id: 'event-loop',
  name: 'Event loop showdown',
  blurb: 'setTimeout vs Promise: which callback runs first?',
  quiz: { q: 'Before you press Next: in what order will the four lines print?', options: ['1 2 3 4', '1 4 2 3', '1 4 3 2', '1 3 4 2'], answer: 2 },
  ...build(`
console.log('1: countdown start');
setTimeout(() => {
  console.log('2: timer done');
}, 0);
Promise.resolve().then(() => {
  console.log('3: promise done');
});
console.log('4: countdown end');`, S => {
    S(1, 'Script starts', 'The whole script is itself one task. Global code goes on the stack and runs top to bottom.', h => {
      h.push('global'); h.out('1: countdown start');
    });
    S(2, 'setTimeout hands off to the browser', 'setTimeout is NOT part of JavaScript, it\'s a Web API the browser provides. JS just says "call this later" and moves on immediately. The timer runs in the browser, off the main thread.', h => {
      h.web('⏱ timer 0 ms → callback A');
    });
    S(2, 'Timer done: into the macrotask queue', 'Zero milliseconds later the browser moves callback A to the macrotask queue (also called the task or callback queue). It does not run yet: the stack is still busy with the script.', h => {
      h.unweb('⏱'); h.macro('callback A (timer)');
    });
    S(5, '.then() goes to the MICROtask queue', 'The promise is already resolved, so its .then callback B is queued straight away, but in a different, higher-priority queue: the microtask queue.', h => {
      h.micro('callback B (.then)');
    });
    S(8, 'Synchronous code always finishes first', 'Line 8 prints immediately. Nothing queued can interrupt running code. JavaScript runs to completion.', h => {
      h.out('4: countdown end');
    });
    S(8, 'Stack empty: the event loop takes over', 'The script task is finished. The event loop\'s rule: when the stack is empty, run EVERY microtask first, then at most one macrotask, then repeat.', h => {
      h.pop(); h.phase('micro');
    });
    S(6, 'Microtask runs', 'Callback B moves onto the stack and prints "3". If it queued more microtasks, they would run too, before anything else.', h => {
      h.takeMicro(); h.push('callback B'); h.out('3: promise done');
    });
    S(6, 'Microtasks drained: time to paint', 'Microtask queue empty. The browser now gets a chance to render (repaint the screen) if needed.', h => {
      h.pop(); h.phase('render');
    });
    S(3, 'Now the macrotask', 'Only now does callback A get its turn, even though its timer finished long before. That\'s why the output is 1, 4, 3, 2.', h => {
      h.phase('macro'); h.takeMacro(); h.push('callback A'); h.out('2: timer done');
    });
    S(3, 'All queues empty', 'The loop keeps spinning, waiting for the next click, timer or network response. Takeaway: setTimeout(fn, 0) means "as soon as possible after everything else", not "now".', h => {
      h.pop(); h.phase('idle');
    });
  })
},

/* ---------------------------------------------------------- */
{
  id: 'fetch-iss',
  name: 'Fetching the ISS',
  blurb: 'A click, fetch(), two awaits and a render: the app\'s core flow.',
  ...build(`
const button = document.querySelector('#now');

async function trackISS() {
  console.log('Requesting ISS…');
  const res = await fetch(ISS_URL);
  const data = await res.json();
  render(data);
}

button.addEventListener('click', trackISS);
console.log('App ready');`, S => {
    S(1, 'Page loads, script runs', 'The global context is created. trackISS is hoisted. querySelector asks the DOM for the button and returns the element.', h => {
      h.push('global');
      h.mem('Global', 'global', [['button', '<button#now>'], ['trackISS', 'ƒ async trackISS()']]);
    });
    S(10, 'Registering a listener', 'addEventListener gives the browser a reference to trackISS and says: "when #now is clicked, queue this". The browser keeps watching, JavaScript moves on.', h => {
      h.web('👂 click listener on #now → trackISS');
    });
    S(11, 'Setup finished', 'Prints "App ready". Notice trackISS has not run at all. We only handed it over.', h => {
      h.out('App ready');
    });
    S(11, 'Idle: the main thread is free', 'Stack empty, queues empty. The page can scroll and animate. Nothing happens until something outside JavaScript (a user, a timer, the network) creates a task.', h => {
      h.pop(); h.phase('idle');
    });
    S(10, '🖱 The user clicks "Fetch now"', 'The browser sees the click, matches our listener and puts a task in the macrotask queue. The listener stays registered for future clicks.', h => {
      h.macro('click → trackISS(event)');
    });
    S(4, 'Event loop runs the click task', 'The stack is empty, so the loop takes the task and calls trackISS. It runs synchronously until its first await.', h => {
      h.phase('macro'); h.takeMacro(); h.push('trackISS(event)');
      h.mem('trackISS()', 'frame', [['res', '⟨uninitialised⟩'], ['data', '⟨uninitialised⟩']]);
      h.out('Requesting ISS…');
    });
    S(5, 'fetch() starts a network request', 'fetch is a Web API. The browser opens the HTTP connection on its own network thread and instantly hands JS a Promise in the "pending" state.', h => {
      h.web('🌐 GET api.wheretheiss.at/v1/satellites/25544');
      h.set('trackISS()', 'res', 'Promise ⟨pending⟩');
    });
    S(5, 'await: pause the function, free the stack', 'await doesn\'t block anything. trackISS is suspended, its variables are saved, and it is popped off the stack. The rest of the page keeps running while we wait.', h => {
      h.pop(); h.kind('trackISS()', 'suspended'); h.phase('idle');
    });
    S(5, 'Waiting… (≈ 200 ms)', 'Meanwhile the ISS dot keeps gliding: requestAnimationFrame callbacks and other tasks run normally. This is how one thread stays responsive.', h => {});
    S(5, 'Response arrives', 'The browser gets the HTTP headers, fulfils the Promise with a Response object and queues a MICROtask: "resume trackISS".', h => {
      h.unweb('🌐'); h.micro('resume trackISS (res = Response)');
    });
    S(5, 'trackISS resumes', 'The loop runs the microtask. trackISS is restored onto the stack exactly where it left off, and res now holds the Response (status 200).', h => {
      h.phase('micro'); h.takeMicro(); h.push('trackISS (resumed)'); h.kind('trackISS()', 'frame');
      h.set('trackISS()', 'res', 'Response {status: 200}');
    });
    S(6, 'res.json(): another async step', 'The body may still be streaming, so reading and parsing it is asynchronous too. Another Web API job, another await, another suspension.', h => {
      h.web('📦 read + parse JSON body'); h.pop(); h.kind('trackISS()', 'suspended'); h.phase('idle');
    });
    S(6, 'Body parsed', 'Parsing is done. The promise resolves and a microtask is queued with the plain JS object.', h => {
      h.unweb('📦'); h.micro('resume trackISS (data = {…})');
    });
    S(6, 'Resume with data', 'data is now a normal object: { latitude: 12.3, longitude: 78.9, altitude: 418, velocity: 27580 }.', h => {
      h.phase('micro'); h.takeMicro(); h.push('trackISS (resumed)'); h.kind('trackISS()', 'frame');
      h.set('trackISS()', 'data', '{latitude: 12.3, longitude: 78.9, …}');
    });
    S(7, 'render(data)', 'A normal synchronous call: render is pushed, updates the stats text and the SVG trail, and returns.', h => {
      h.push('render(data)');
    });
    S(8, 'Done: then the browser paints', 'render and trackISS pop. The async function\'s own promise resolves (nobody is waiting on it). With the stack empty, the browser repaints and the new position appears.', h => {
      h.pop(); h.pop(); h.unmem('trackISS()'); h.phase('render');
    });
  })
},

/* ---------------------------------------------------------- */
{
  id: 'polling',
  name: 'Polling + errors',
  blurb: 'setInterval keeps asking; try/catch survives a failed request.',
  ...build(`
let fails = 0;

setInterval(async () => {
  try {
    const pos = await getISS();
    draw(pos);
  } catch (err) {
    fails++;
    console.log('Failed ' + fails + ', retrying');
  }
}, 5000);`, S => {
    S(1, 'A counter in the global scope', 'let creates a block-scoped variable. The arrow function below will read and change it later, long after this line ran.', h => {
      h.push('global'); h.mem('Global', 'global', [['fails', '0']]);
    });
    S(3, 'setInterval: a repeating timer', 'The browser now owns a timer that fires every 5000 ms and queues our arrow function (we\'ll call it tick) each time. It returns an id you can pass to clearInterval to stop it. ORBIT\'s Pause button does exactly that.', h => {
      h.web('⏱ every 5000 ms → tick');
    });
    S(11, 'Script done, 5 seconds pass', 'Stack empty. The timer counts down in the browser.', h => {
      h.pop(); h.phase('idle');
    });
    S(3, 'Tick #1 is queued', 'Each time the timer fires, a new task goes into the macrotask queue. The timer itself stays in Web APIs for next time.', h => {
      h.macro('tick #1');
    });
    S(5, 'Tick #1 runs and fetches', 'The loop runs tick. getISS() starts a fetch, and await suspends tick.', h => {
      h.phase('macro'); h.takeMacro(); h.push('tick #1');
      h.web('🌐 GET ISS position'); h.pop(); h.phase('idle');
      h.mem('tick #1', 'suspended', [['pos', 'Promise ⟨pending⟩']]);
    });
    S(6, 'Success: draw it', 'The response comes back, a microtask resumes tick, pos gets the position, and draw() updates the map.', h => {
      h.unweb('🌐'); h.phase('micro'); h.push('tick #1 (resumed)'); h.kind('tick #1', 'frame');
      h.set('tick #1', 'pos', '{lat: 21.4, lon: 80.2}'); h.push('draw(pos)');
    });
    S(6, 'Tick #1 finished', 'Stack empty again. Five seconds later…', h => {
      h.pop(); h.pop(); h.unmem('tick #1'); h.phase('idle');
    });
    S(5, 'Tick #2: Wi-Fi drops', 'Same code, but this time the request can\'t reach the server.', h => {
      h.macro('tick #2'); h.phase('macro'); h.takeMacro(); h.push('tick #2');
      h.web('🌐 GET ISS position'); h.pop(); h.phase('idle');
      h.mem('tick #2', 'suspended', [['pos', 'Promise ⟨pending⟩']]);
    });
    S(5, 'The promise REJECTS', 'fetch rejects with "TypeError: Failed to fetch". A rejection is queued as a microtask just like a success. (Note: a 404 or 500 does NOT reject fetch. You must check res.ok yourself, as api.js does.)', h => {
      h.unweb('🌐'); h.micro('resume tick #2 with error');
    });
    S(7, 'await throws: jump to catch', 'When a rejected promise is awaited, the await line throws. Control skips draw() and jumps into the catch block with the error.', h => {
      h.phase('micro'); h.takeMicro(); h.push('tick #2 (resumed)'); h.kind('tick #2', 'frame');
      h.set('tick #2', 'err', 'TypeError: Failed to fetch');
    });
    S(8, 'fails++ reaches the outer scope', 'tick has no fails of its own, so the engine looks outward through the scope chain and finds the global one. 0 becomes 1.', h => {
      h.set('Global', 'fails', '1');
    });
    S(9, 'Log and keep going', 'The page doesn\'t crash and the interval keeps ticking. Without try/catch you\'d get "Uncaught (in promise) TypeError" in the console. In ORBIT, getISS() catches the error itself and returns the orbit model, so the map keeps moving even offline.', h => {
      h.out('Failed 1, retrying'); h.pop(); h.unmem('tick #2'); h.phase('idle');
    });
  })
},

/* ---------------------------------------------------------- */
{
  id: 'closures',
  name: 'Countdown closures',
  blurb: 'How each launch countdown remembers its own rocket.',
  ...build(`
function makeCountdown(name, launchAt) {
  return function update() {
    const left = Math.round((launchAt - Date.now()) / 1000);
    console.log(name + ': T-' + left + 's');
  };
}

const f9 = makeCountdown('Falcon 9', Date.now() + 3000);
const pslv = makeCountdown('PSLV', Date.now() + 9000);
setInterval(() => { f9(); pslv(); }, 1000);`, S => {
    S(1, 'Creation phase', 'makeCountdown is hoisted. f9 and pslv are in the Temporal Dead Zone.', h => {
      h.push('global');
      h.mem('Global', 'global', [['makeCountdown', 'ƒ'], ['f9', '⟨uninitialised⟩'], ['pslv', '⟨uninitialised⟩']]);
    });
    S(8, 'Call makeCountdown("Falcon 9", …)', 'A new frame holds name and launchAt.', h => {
      h.push('makeCountdown("Falcon 9")');
      h.mem('makeCountdown()', 'frame', [['name', '"Falcon 9"'], ['launchAt', 'now + 3000']]);
    });
    S(2, 'A function is born inside a function', 'update is created here. Every function quietly keeps a link to the scope it was created in. That link is what makes a closure.', h => {
      h.set('makeCountdown()', 'update', 'ƒ update ↗ links to this scope');
    });
    S(8, 'The frame pops, but its variables survive', 'Normally name and launchAt would be thrown away. But update still points at them, so the garbage collector keeps them alive. That kept-alive bundle is the closure.', h => {
      h.pop(); h.unmem('makeCountdown()');
      h.mem('Closure of f9', 'closure', [['name', '"Falcon 9"'], ['launchAt', 'now + 3000']]);
      h.set('Global', 'f9', 'ƒ update');
    });
    S(9, 'Same factory, separate memory', 'A second call makes a second frame, and so a second, independent closure. Same code, different data.', h => {
      h.mem('Closure of pslv', 'closure', [['name', '"PSLV"'], ['launchAt', 'now + 9000']]);
      h.set('Global', 'pslv', 'ƒ update');
    });
    S(10, 'One timer for all countdowns', 'setInterval hands the browser a callback that calls both. ORBIT does the same: one setInterval drives every launch card.', h => {
      h.web('⏱ every 1000 ms → () => { f9(); pslv(); }'); h.pop(); h.phase('idle');
    });
    S(3, '1 s later: f9() runs', 'Inside update there\'s no local launchAt, so the engine checks the closure, finds Falcon 9\'s value, and computes 2 seconds left.', h => {
      h.macro('interval callback'); h.phase('macro'); h.takeMacro();
      h.push('interval callback'); h.push('f9 → update()');
      h.out('Falcon 9: T-2s');
    });
    S(4, 'pslv() runs: same code, other closure', 'Identical function body, but this closure holds "PSLV" and its own launch time.', h => {
      h.pop(); h.push('pslv → update()'); h.out('PSLV: T-8s');
    });
    S(10, 'And again every second', 'Both pop. Each tick reads fresh Date.now() against the remembered launchAt. Closures give each countdown private state without any global variables.', h => {
      h.pop(); h.pop(); h.phase('idle');
    });
  })
}
];
