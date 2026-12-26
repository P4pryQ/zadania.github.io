/* „Zgłoś błąd” w trybie nauki. Wysyłka jest podstawiona – nic nie trafia do prawdziwego serwisu. */
export const ekrany = ["komputer", "telefon"];
export default async function ({ w, p }) {
  await p.ev(`(()=>{window.wyslane=[];const f=window.fetch;window.fetch=(u,o)=>u===WEB3FORMS_ENDPOINT_URL?(wyslane.push(JSON.parse(o.body)),Promise.resolve(new Response('{"success":true}',{status:200}))):f(u,o);
    startStudy([TASKS.find(t=>t.type==="open"&&!blankParts(t)),TASKS.find(t=>t.type==="abcd")]);sIn.value="5";sWork.value="moje";return 1})()`);
  const guzik = "#studyBody [data-report]", id = await p.ev("S.list[0].id");
  await p.klik(guzik);
  const o = await p.ev(`(()=>{const r=rpSend.getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return{otwarte:!rpBg.hidden,naWierzchu:!!e&&rpBg.contains(e),id:reportTask?.id}})()`);
  w.ok("okno zgłoszenia otwiera się nad nauką, z właściwym zadaniem", o.otwarte && o.naWierzchu && o.id === id, o);
  await p.ev(`rpDesc.value="Test: literówka";1`); await p.klik("#rpSend"); await p.az(`rpSt.className.includes("ok")`, 3000);
  const z = await p.ev("wyslane"); w.ok("zgłoszenie ma numer zadania i opis", z.length === 1 && z[0].task_id === id && z[0].description === "Test: literówka", z);
  await p.klawisz("Escape"); w.ok("po zamknięciu nauka trwa dalej, wpisana treść zostaje, fokus wraca", await p.ev(`rpBg.hidden&&!study.hidden&&S.i===0&&!S.answered&&sIn.value==="5"&&sWork.value==="moje"&&document.activeElement.dataset.report===${JSON.stringify(id)}`));
  await p.klik("#sCheck"); w.ok("przycisk jest też po sprawdzeniu", await p.ev(`document.querySelector(${JSON.stringify(guzik)}).offsetHeight>0`));
  await p.klik("#sNext"); await p.klik(guzik); w.ok("przy następnym zadaniu zgłasza to następne", await p.ev("reportTask.id===S.list[1].id")); await p.klik("#rpCancel");
  await p.ev(`checkAbcd("ABCD".split("").find(k=>k!==S.list[1].answer.trim()));1`); await p.klik("#sNext"); await p.klik(guzik); w.ok("działa też w podsumowaniu", await p.ev("!rpBg.hidden&&S.list.includes(reportTask)")); await p.klik("#rpCancel");
}
