const form = document.querySelector("#purchase-form");
const money = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
});

// Statistics Canada's Market Basket Measure is used only as a basic-needs
// reference point. The user's actual expenses remain the source of truth.
const cityProfiles = {
  toronto: { name: "Toronto", basicNeeds: 2620 },
  vancouver: { name: "Vancouver", basicNeeds: 2568 },
  montreal: { name: "Montréal", basicNeeds: 2300 },
  calgary: { name: "Calgary", basicNeeds: 2355 },
  ottawa: { name: "Ottawa–Gatineau", basicNeeds: 2450 },
  edmonton: { name: "Edmonton", basicNeeds: 2344 },
  other: { name: "your area", basicNeeds: 2300 },
};

const goalLanguage = {
  home: "your home fund",
  retirement: "your long-term investments",
  freedom: "greater financial flexibility",
  enjoyment: "your lifestyle budget",
};

function value(id) {
  const rawValue = document.querySelector(`#${id}`).value.replaceAll(",", "");
  return Math.max(0, Number(rawValue) || 0);
}

const moneyInputs = document.querySelectorAll("#price, .formatted-money");

function formatMoneyInput(input) {
  const digits = input.value.replace(/[^0-9]/g, "");
  input.value = digits ? Number(digits).toLocaleString("en-CA") : "";
}

moneyInputs.forEach((input) => {
  formatMoneyInput(input);
  input.addEventListener("input", () => formatMoneyInput(input));
});

function calculate() {
  const price = value("price");
  const income = value("income");
  const expenses = value("expenses");
  const savings = value("savings");
  const otherNetWorth = value("networth");
  const monthlyDebt = value("debt");
  const age = value("age");
  const type = new FormData(form).get("type");
  const goal = document.querySelector("#goal").value;
  const city = cityProfiles[document.querySelector("#city").value];

  // Temporary Canadian take-home estimate until the tax module is introduced.
  const estimatedTakeHome = income * 0.72 / 12;
  const monthlyObligations = expenses + monthlyDebt;
  const monthlySurplus = estimatedTakeHome - monthlyObligations;
  const liquidAfterPurchase = savings - price;
  const postPurchaseSavings = Math.max(0, savings - price);
  const postPurchaseBuffer = monthlyObligations ? postPurchaseSavings / monthlyObligations : 0;
  const totalNetWorth = savings + otherNetWorth;
  const netWorthShare = totalNetWorth ? price / totalNetWorth : 1;
  const incomeRatio = income ? price / income : 1;
  const debtLoad = estimatedTakeHome ? monthlyDebt / estimatedTakeHome : 1;
  const savingsRate = estimatedTakeHome ? monthlySurplus / estimatedTakeHome : -1;
  const opportunityCost = price * (Math.pow(1.06, 5) - 1);
  const belowLocalFloor = expenses < city.basicNeeds * 0.8;

  // Three independent dimensions: resilience, cash flow, and proportionality.
  const resilienceScore = Math.min(100, (postPurchaseBuffer / 6) * 100);
  const cashFlowScore = Math.max(0, Math.min(100, (savingsRate / 0.2) * 100));
  const categoryLimit = type === "car" ? 0.35 : 0.12;
  const proportionalityScore = Math.max(0, 100 - (incomeRatio / categoryLimit) * 55 - netWorthShare * 35);

  let score = resilienceScore * 0.45 + cashFlowScore * 0.3 + proportionalityScore * 0.25;
  score -= Math.min(15, debtLoad * 30);
  if (belowLocalFloor) score -= 5;
  if (age >= 50 && goal === "retirement") score -= 7;
  if (goal === "enjoyment") score += 4;

  // Hard safety gates prevent a strong income from masking fragile finances.
  if (monthlySurplus <= 0) score = Math.min(score, 20);
  if (postPurchaseBuffer < 1) score = Math.min(score, 28);
  else if (postPurchaseBuffer < 3) score = Math.min(score, 42);
  if (debtLoad > 0.35) score = Math.min(score, 35);
  score = Math.round(Math.max(8, Math.min(95, score)));

  let verdict;
  if (score >= 76) {
    verdict = {
      label: "Financially comfortable",
      heading: "Yes—without the regret.",
      copy: `This ${type === "car" ? "car" : "purchase"} preserves a healthy cash reserve, fits your monthly cash flow, and does not dominate your overall net worth.`,
    };
  } else if (score >= 55) {
    verdict = {
      label: "A considered stretch",
      heading: "Possible, with trade-offs.",
      copy: `You can make this work, but the purchase meaningfully reduces your financial buffer and delays ${goalLanguage[goal]}. A lower price or a longer saving period would materially improve the decision.`,
    };
  } else if (score >= 35) {
    verdict = {
      label: "Financially fragile",
      heading: "Not at this price.",
      copy: `The purchase leaves too little resilience after your living costs and debt payments. Your income alone cannot make up for the loss of liquidity.`,
    };
  } else {
    verdict = {
      label: "Protect your future self",
      heading: "This is a clear not yet.",
      copy: monthlySurplus <= 0
        ? `Your current monthly obligations already meet or exceed take-home pay. Adding this purchase would increase financial pressure rather than enjoyment.`
        : `This purchase would consume your liquid savings and leave less than one month of essential costs available. Waiting protects your options.`,
    };
  }

  const minimumReserve = monthlyObligations * 6;
  const safeCashPrice = Math.max(0, savings - minimumReserve);
  const proportionalPrice = Math.min(income * categoryLimit, totalNetWorth * (type === "car" ? 0.2 : 0.08));
  const targetPrice = Math.max(0, Math.min(price, safeCashPrice, proportionalPrice));
  const netWorthPercent = totalNetWorth ? Math.round(netWorthShare * 100) : 100;

  document.querySelector("#score").textContent = score;
  document.querySelector("#verdict-label").textContent = verdict.label;
  document.querySelector("#verdict-heading").textContent = verdict.heading;
  document.querySelector("#verdict-copy").textContent = `${verdict.copy}${belowLocalFloor ? ` Your stated expenses are also below the basic-needs benchmark for ${city.name}, so the estimate may be optimistic.` : ""}`;
  document.querySelector("#income-ratio").textContent = liquidAfterPurchase >= 0 ? money.format(liquidAfterPurchase) : "$0";
  document.querySelector("#income-note").textContent = liquidAfterPurchase >= 0
    ? `${postPurchaseBuffer.toFixed(1)} months of essential costs`
    : `${money.format(Math.abs(liquidAfterPurchase))} more than current savings`;
  document.querySelector("#opportunity-cost").textContent = money.format(opportunityCost);
  document.querySelector("#goal-impact").textContent = `${netWorthPercent}%`;
  document.querySelector("#goal-note").textContent = netWorthPercent > 35
    ? "a highly concentrated purchase"
    : "of total current net worth";
  document.querySelector("#score-ring").style.borderTopColor = score >= 55 ? "#17182f" : "#ff6d5b";

  document.querySelector("#recommendation").innerHTML = targetPrice > 0
    ? `Keep the price near <strong>${money.format(targetPrice)}</strong> and preserve <strong>${money.format(minimumReserve)}</strong> as a six-month reserve.`
    : `Build liquid savings to at least <strong>${money.format(minimumReserve)}</strong> before taking on this purchase.`;
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  calculate();
  document.querySelector(".result-panel").scrollIntoView({ behavior: "smooth", block: "center" });
});

document.querySelector("#year").textContent = new Date().getFullYear();
calculate();
