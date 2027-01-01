/* Older generated calendar pages boot the same persistent V2 player as the homepage. */
(() => {
  if (globalThis.HarderBPMRadio || globalThis.HarderBPMRadioBooting) return;
  globalThis.HarderBPMRadioBooting = true;
  const base = new URL('../',document.currentScript.src);
  function load(name) {
    const source = new URL(name,base).href;
    return new Promise(resolve => {
      const script=document.createElement('script');
      script.src=source;script.onload=()=>resolve(true);script.onerror=()=>resolve(false);
      document.head.append(script);
    });
  }
  Promise.all([
    globalThis.HarderBPMStationPicker?true:load('station-picker.js'),
    document.querySelector('.report-dialog')?true:load('report.js')
  ]).then(()=>load('app.js'));
})();
