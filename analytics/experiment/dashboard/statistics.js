"use strict";
(() => {
  function tail(z) {
    if (z < 0) return 1 - tail(-z);
    const density = Math.exp(-z*z/2) / Math.sqrt(2*Math.PI);
    if (z >= 2.5) {
      let fraction = 0;
      for (let i = 70; i > 0; i--) fraction = i/(z+fraction);
      return density/(z+fraction);
    }
    let term = z;
    let series = z;
    for (let i = 3; Math.abs(term) > 1e-17; i += 2) {
      term *= z*z/i;
      series += term;
    }
    return 0.5 - density*series;
  }
  function bisect(test, hi = 80) {
    let lo = 0;
    for (let i = 0; i < 50; i++) {
      const mid = (lo+hi)/2;
      if (test(mid)) hi = mid; else lo = mid;
    }
    return (lo+hi)/2;
  }
  const prob = v => Number.isFinite(v) && v > 0 && v < 1;
  const size = n => Number.isSafeInteger(n) && n > 0;
  const effectSize = (p, q) => 2*(Math.asin(Math.sqrt(q))-Math.asin(Math.sqrt(p)));
  const critical = a => bisect(x => tail(x) <= a/2);
  const noncentralPower = (u, z) => tail(z-u)+tail(z+u);
  function wilson(p, n, z) {
    const factor = 1+z*z/n;
    const center = (p+z*z/(2*n))/factor;
    const margin = z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/factor;
    return [Math.max(0,center-margin),Math.min(1,center+margin)];
  }
  function assess({nA,nB,xA,xB,alpha,share,practical}) {
    if (!size(nA) || !size(nB) || !Number.isSafeInteger(xA) || !Number.isSafeInteger(xB) ||
        xA < 0 || xB < 0 || xA > nA || xB > nB || !prob(alpha) || !prob(share) ||
        !Number.isFinite(practical) || practical < 0 || practical > 1) {
      throw new Error("Enter valid integer counts, probabilities between 0 and 100%, and a practical threshold from 0 to 100 pp.");
    }
    const a = xA/nA, b = xB/nB, difference = b-a, pool = (xA+xB)/(nA+nB);
    const z = critical(alpha);
    const [lowA,highA] = wilson(a,nA,z), [lowB,highB] = wilson(b,nB,z);
    const low = Math.max(-1,difference-Math.hypot(b-lowB,highA-a));
    const high = Math.min(1,difference+Math.hypot(highB-b,a-lowA));
    const eA = (nA+nB)*(1-share), eB = (nA+nB)*share;
    const stat = (nA-eA)**2/eA+(nB-eB)**2/eB;
    const srm = Math.min(eA,eB)>=5 ? 2*tail(Math.sqrt(stat)) : null;
    const sufficient = Math.min(nA*pool,nB*pool,nA*(1-pool),nB*(1-pool))>=5;
    const p = sufficient ? 2*tail(Math.abs(difference)/Math.sqrt(pool*(1-pool)*(1/nA+1/nB))) : null;
    let gate = "Eligible for Statistical Assessment", decision = "Inconclusive";
    if (srm !== null && srm <= .01) gate = "Hold";
    else if (p === null || srm === null) gate = "Insufficient Evidence";
    else if (p <= alpha && low > practical) decision = "Evidence of Improvement";
    else if (p <= alpha && high < -practical) decision = "Evidence of Harm";
    return {a,b,difference,lift:a ? difference/a : null,low,high,h:effectSize(a,b),p,srm,gate,decision};
  }
  function plan({baseline,effect,alpha,target,share,budgetA,budgetB}) {
    if (!prob(baseline) || !prob(baseline+effect) || effect === 0 || !prob(alpha) ||
        !prob(target) || target <= alpha || !prob(share) || !size(budgetA) || !size(budgetB)) {
      throw new Error("Enter valid rates, a nonzero effect, target power above alpha, and positive integer budgets.");
    }
    const z = critical(alpha);
    const u = bisect(x => noncentralPower(x,z) >= target);
    const h = Math.abs(effectSize(baseline,baseline+effect));
    const nA = Math.ceil((u/h)**2/share);
    const nB = Math.ceil((u/h)**2/(1-share));
    if (!size(nA) || !size(nB)) throw new Error("The planned sample exceeds safe integer precision.");
    const achieved = noncentralPower(h*Math.sqrt(nA*nB/(nA+nB)),z);
    const upper = Math.asin(Math.sqrt(baseline)) + u/Math.sqrt(budgetA*budgetB/(budgetA+budgetB))/2;
    return {nA,nB,achieved,beta:1-achieved,mde:upper >= Math.PI/2 ? null : Math.sin(upper)**2-baseline};
  }
  window.experimentMethods = {assess,plan};
})();
