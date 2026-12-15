"use strict";
const {columns, rows} = window.experimentData;
const experiments = rows.map(row => Object.fromEntries(columns.map((key, i) => [key,row[i]])));
const id = key => document.getElementById(key);
const counts = new Intl.NumberFormat("en-US");
const pct = value => value === null ? "—" : (value*100).toFixed(2)+"%";
const pp = value => (value*100).toFixed(3)+" pp";
const integer = value => value === null ? "—" : counts.format(value);
const ratio = value => value === null ? "—" : value.toFixed(2)+"×";
const probability = value => value === null ? "—" : (value > 0 && value < .0001 ? value.toExponential(2) : value.toFixed(4));
const dispositions = ["Hold","Review Required","Insufficient Evidence","Rerun Recommended","Descriptive Only"];
const filters = ["cohort","disposition","variants","month"];
const actions = {
  questioned_date_span: "Assignment was questioned by the archive authors during the overlapped calendar interval. Recover assignment records before effect assessment.",
  invalid_counts: "At least one package has an invalid denominator or outcome count. Resolve the measurement discrepancy before review.",
  ambiguous_content_signature: "At least two packages share the same observed creative signature. Recover package IDs and lineage.",
  outside_review_period: "This experiment contributes to the archive inventory. Its outcomes are outside the registered periods.",
  outside_variant_shape: "Its date span is in review scope. Its package count is outside the three- or four-package rule.",
  small_arm_screen: "At least one arm is below the illustrative 100-impression review threshold. Obtain stronger exposure evidence.",
  observed_exposure_skew: "Check expected allocation and delivery. Consider a fresh experiment if the decision remains live.",
  assignment_unverified: "Retain for description. Recover assignment probabilities, unit identifiers and delivery records before effect assessment."
};
function element(tag, value, css) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (css) node.className = css;
  return node;
}
const byMonth = [...new Set(experiments.map(row=>row.month))].sort();
const shapes = [...new Set(experiments.map(row=>row.variants))].sort((a,b)=>a-b);
for (const [name, options] of [["month",byMonth],["variants",shapes]]) {
  options.forEach(value => id(name).append(element("option",value)));
}

let page = 0;
const pageSize = 12;
function subset() {
  const query = id("find").value.trim().toUpperCase();
  return experiments.filter(row => filters.every(key => !id(key).value || String(row[key]) === id(key).value)
                                  && (!query || row.experiment.includes(query)));
}
function selectFilter(name,value) {
  id(name).value = id(name).value === value ? "" : value;
  page = 0;
  paint();
}
function timeline(entries) {
  const target = id("timeline");
  target.replaceChildren();
  const oldLabels = target.nextElementSibling;
  if (oldLabels && oldLabels.matches(".timeline-labels")) oldLabels.remove();
  if (!entries.length) {
    target.append(element("p","No experiments match the current filters.","empty"));
    return;
  }
  const monthly = new Map();
  for (const row of entries) {
    const totals = monthly.get(row.month) || [0,0];
    totals[row.risk_window]++;
    monthly.set(row.month,totals);
  }
  const limit = Math.max(...[...monthly.values()].map(([other,flag])=>other+flag));
  target.append(element("span",integer(limit),"scale-mark scale-top"),element("span","0","scale-mark scale-bottom"));
  for (const month of byMonth) {
    const [other,flagged] = monthly.get(month) || [0,0];
    const button = element("button",undefined,"month-bar");
    button.type = "button";
    button.title = month+" · "+integer(other+flagged)+" experiments · "+integer(flagged)+" flagged";
    button.setAttribute("aria-label",button.title);
    button.disabled = other+flagged === 0;
    for (const [n,color] of [[other,"other"],[flagged,"flagged"]]) {
      const bar = element("span",undefined,color);
      bar.style.height = (100*n/limit)+"%";
      button.append(bar);
    }
    button.onclick = () => selectFilter("month",month);
    target.append(button);
  }
  const labels = element("div",undefined,"timeline-labels");
  target.after(labels);
  labels.append(...[byMonth[0],"First package month",byMonth.at(-1)].map(x=>element("span",x)));
}
function showDetail(row) {
  const detail = id("detail");
  detail.replaceChildren(element("strong",row.experiment+" / "+row.disposition),
    element("p",row.first_date+" to "+row.last_date+" · "+integer(row.clicks)+" clicks · "+ratio(row.exposure_ratio)+" max/min exposure"),
    element("p",actions[row.reason]));
  detail.hidden = false;
}
function paint() {
  const scoped = subset();
  const retained = scoped.filter(row => row.retained);
  const n = retained.reduce((acc,row)=>acc+row.impressions,0);
  const x = retained.reduce((acc,row)=>acc+row.clicks,0);
  const availableCtr = retained.length ? retained.reduce((acc,row)=>acc+row.ctr,0)/retained.length : null;
  id("experiment-count").textContent = integer(scoped.length);
  id("retained-count").textContent = integer(retained.length);
  id("risk-count").textContent = integer(scoped.reduce((acc,row)=>acc+row.risk_window,0));
  id("pooled-ctr").textContent = pct(n ? x/n : null);
  id("mean-ctr").textContent = pct(availableCtr);
  timeline(scoped);
  id("decision-chart").replaceChildren();
  for (const decision of dispositions) {
    const count = scoped.filter(row=>row.disposition===decision).length;
    const button = element("button",undefined,"decision-row");
    button.type = "button";
    const track = element("span"), bar = element("i");
    bar.style.width = (scoped.length ? 100*count/scoped.length : 0)+"%";
    track.append(bar);
    button.append(element("span",decision),track,element("strong",integer(count)));
    button.onclick = () => selectFilter("disposition",decision);
    id("decision-chart").append(button);
  }
  id("detail").hidden = true;
  id("rows").replaceChildren();
  const start = page*pageSize, stop = Math.min(start+pageSize,scoped.length);
  for (const row of scoped.slice(start,stop)) {
    const tr = element("tr"), key = element("td"), button = element("button",row.experiment,"key");
    button.onclick = () => showDetail(row);
    key.append(button);
    tr.append(key,...[row.cohort,row.first_date,row.variants,integer(row.impressions),
                      pct(row.ctr),ratio(row.exposure_ratio),row.disposition]
      .map((value,i)=>element("td",value,i>=2 && i<=5 ? "num" : undefined)));
    id("rows").append(tr);
  }
  if (!scoped.length) {
    const tr = element("tr"), note = element("td","No experiments match the current filters.");
    note.colSpan = 8;
    tr.append(note);
    id("rows").append(tr);
  }
  id("previous").disabled = page === 0;
  id("next").disabled = stop >= scoped.length;
  id("page-status").textContent = scoped.length ? (start+1)+"–"+stop+" of "+integer(scoped.length) : "0 results";
}
function bindPlanner(key, output, method, format) {
  const form = id(key), target = id(output);
  const update = () => {
    const fields = Object.fromEntries([...new FormData(form)].map(([name,value]) =>
      [name, value === "" ? NaN : Number(value)/(["nA","nB","xA","xB","budgetA","budgetB"].includes(name) ? 1 : 100)]));
    target.replaceChildren();
    try {
      for (const [label,value] of format(method(fields))) {
        const line = element("div");
        line.append(element("dt",label),element("dd",value));
        target.append(line);
      }
    } catch (error) {
      const errorDiv = element("div");
      errorDiv.append(element("dt","Check inputs"),element("dd",error.message));
      target.append(errorDiv);
    }
  };
  form.addEventListener("input",update);
  form.addEventListener("submit",event=>event.preventDefault());
  form.addEventListener("reset",()=>window.setTimeout(update,0));
  update();
}
bindPlanner("assessment","assessment-output",window.experimentMethods.assess, r=>[
  ["Assessment",r.gate],["Decision",r.decision],["CTR A / B",pct(r.a)+" / "+pct(r.b)],
  ["Absolute difference",pp(r.difference)],["Relative lift",pct(r.lift)],
  ["Difference interval",pp(r.low)+" to "+pp(r.high)],["Two-sided p-value",probability(r.p)],
  ["SRM p-value",probability(r.srm)],["Cohen’s h",r.h.toFixed(4)]
]);
bindPlanner("planning","planning-output",window.experimentMethods.plan, r=>[
  ["Required sample A",integer(r.nA)],["Required sample B",integer(r.nB)],
  ["Required total",integer(r.nA+r.nB)],["Planned power",pct(r.achieved)],
  ["Type II probability",pct(r.beta)],["Positive MDE at budget",r.mde === null ? "—" : pp(r.mde)]
]);
id("filters").addEventListener("change",()=>{page=0;paint();});
id("filters").addEventListener("reset",()=>setTimeout(()=>{id("find").value="";page=0;paint();},0));
id("find").addEventListener("input",()=>{page=0;paint();});
id("previous").onclick = () => {page--;paint();};
id("next").onclick = () => {page++;paint();};
for (const key of ["archive","scenario"]) {
  id(key+"-tab").onclick = () => {
    for (const name of ["archive","scenario"]) {
      id(name).hidden = key !== name;
      id(name+"-tab").setAttribute("aria-pressed",String(key===name));
    }
  };
}
paint();
