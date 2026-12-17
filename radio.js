// One display from initial navigation to first draw. Only texture callbacks move the needle.
function radioLoader(root, logo, retry) {
  const face = document.createElement('div');
  face.className = 'radio-face radio-seek';
  face.innerHTML = `
    <img width="326" height="96" alt="Doppler Radio">
    <div class="radio-tuner">
      <div class="radio-wave" aria-hidden="true"><span class="radio-head"></span></div>
      <div class="radio-display">
        <span><span class="radio-meter" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span role="status">Tuning in</span></span>
        <span class="radio-readout">Leicester, UK</span>
      </div>
    </div>
    <p class="radio-cue">Choose <b>DJ spot</b> to step behind the decks.</p>
    <button type="button" hidden>Try again</button>`;
  const find = selector => face.querySelector(selector);
  find('img').src = logo;
  const wave = find('.radio-wave');
  const label = find('[role=status]');
  const readout = find('.radio-readout');
  const button = find('button');
  button.onclick = retry;
  // Fixed percussion envelope, independent of network speed. No audio or timers.
  let path = '';
  for (let i = 0; i < 160; i++) {
    const beat = (i + 1) % 20;
    const noise = Math.abs(Math.sin(17.17 * i * i + 3));
    const amp = 7 + 33 * Math.exp(-beat / 6) + 14 * Math.sin(i * .21) ** 4 + 5 * Math.cos(i * .63);
    const h = Math.min(49, Math.max(2, Math.round(amp * (.32 + noise * .74))));
    path += 'M' + (i*4+2) + ' ' + (50-h) + 'v' + (h*2);
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 640 100');
  svg.setAttribute('preserveAspectRatio','none');
  const line = document.createElementNS(svg.namespaceURI,'path');
  line.setAttribute('d',path);
  line.setAttribute('stroke-width',2.6);
  line.setAttribute('stroke','currentColor');
  svg.append(line);
  const lit = svg.cloneNode(true);
  lit.classList.add('radio-lit');
  svg.style.color = '#768076';
  const scan = lit.cloneNode(true);
  scan.setAttribute('class','radio-scan');
  wave.append(svg, lit, scan);
  root.replaceChildren(face);
  root.hidden = false;
  let last = 0;
  let timer;
  function warn() {
    find('.radio-cue').textContent = 'Taking longer than usual. Keep waiting or try again.';
    button.hidden = false;
  }
  function resetTimer() {
    clearTimeout(timer);
    timer = setTimeout(warn, 30000);
  }
  resetTimer();
  return ({state, done, total}) => {
    if (state === 'ready' || state === 'closed') {
      clearTimeout(timer);
      root.hidden = true;
      root.replaceChildren();
    } else if (state === 'error') {
      clearTimeout(timer);
      label.textContent = 'Signal lost';
      readout.textContent = '';
      find('.radio-cue').textContent = 'The room couldn’t load. Check your connection or WebGL support.';
      button.hidden = false;
    } else if (state === 'progress' && Number.isInteger(done) && Number.isInteger(total)
        && total > 0 && done <= total && done / total > last) {
      resetTimer();
      last = done / total;
      face.classList.remove('radio-seek');
      wave.style.setProperty('--tuned', last * 100 + '%');
      const title = done === total ? 'Finishing the room' : 'Building the room';
      if (label.textContent !== title) label.textContent = title;
      readout.textContent = done + ' / ' + total;
    }
  };
}
