import React, { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertTriangle, CheckCircle2, Wallet, ShieldAlert, BookOpen, BarChart3, RefreshCw, Wifi, WifiOff, TrendingUp, CandlestickChart, Download } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

function fmtCurrency(value: number) {
  if (!Number.isFinite(value)) return "£0.00";
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function fmtNumber(value: number, digits = 2) {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

type AssetType = "BTC" | "ETH" | "Stock / ETF" | "Custom";
type PositionMode = "Fractional" | "Whole Units";
type Direction = "Long" | "Short";
type SetupType = "Trend Pullback" | "Range Breakout" | "Support/Resistance Reversal" | "Liquidity Sweep";
type TargetMode = "manual" | "2R" | "3R";

type JournalTrade = {
  id: string;
  date: string;
  asset: AssetType;
  customAssetName?: string;
  positionMode: PositionMode;
  direction: Direction;
  setupType: SetupType;
  entry: number;
  stop: number;
  target: number;
  positionSize: number;
  riskAmount: number;
  rr: number;
  status: "Open" | "Target Hit" | "Stopped Out" | "Manual Exit" | "Break Even";
  exitPrice?: number;
  resultAmount: number;
  resultR: number;
  notes: string;
  emotion: string;
  ruleBreak: boolean;
  followedSystem: boolean;
};

type PersistedSettings = {
  accountBalance: number;
  riskPerTradePct: number;
  maxDailyLossPct: number;
  maxWeeklyLossPct: number;
  maxOpenRiskPct: number;
  asset: AssetType;
  customAssetName: string;
  positionMode: PositionMode;
  direction: Direction;
  setupType: SetupType;
  tradeDate: string;
  emotion: string;
  targetMode: TargetMode;
  journal: JournalTrade[];
};

const STORAGE_KEY = "swing-trade-risk-assistant";
const DEFAULT_SETTINGS: PersistedSettings = {
  accountBalance: 250,
  riskPerTradePct: 1,
  maxDailyLossPct: 2,
  maxWeeklyLossPct: 5,
  maxOpenRiskPct: 3,
  asset: "BTC",
  customAssetName: "",
  positionMode: "Fractional",
  direction: "Long",
  setupType: "Trend Pullback",
  tradeDate: todayISO(),
  emotion: "Calm",
  targetMode: "manual",
  journal: [],
};

async function fetchAssetPriceGBP(asset: AssetType) {
  if (asset === "BTC") {
    const response = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=gbp", { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error("Failed to fetch BTC price");
    const data = await response.json();
    const price = data?.bitcoin?.gbp;
    if (typeof price !== "number") throw new Error("Invalid BTC price response");
    return price;
  }

  if (asset === "ETH") {
    const response = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=gbp", { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error("Failed to fetch ETH price");
    const data = await response.json();
    const price = data?.ethereum?.gbp;
    if (typeof price !== "number") throw new Error("Invalid ETH price response");
    return price;
  }

  throw new Error("Auto price unavailable for this asset");
}

// Demo helper to quickly populate the journal so the user can see how it looks
function demoTrades(): JournalTrade[] {
  return [
    {
      id: "demo1",
      date: todayISO(),
      asset: "BTC",
      positionMode: "Fractional",
      direction: "Long",
      setupType: "Trend Pullback",
      entry: 50000,
      stop: 49000,
      target: 53000,
      positionSize: 0.01,
      riskAmount: 2.5,
      rr: 3,
      status: "Target Hit",
      exitPrice: 53000,
      resultAmount: 7.5,
      resultR: 3,
      notes: "Demo winning trade",
      emotion: "Calm",
      ruleBreak: false,
      followedSystem: true
    },
    {
      id: "demo2",
      date: todayISO(),
      asset: "Stock / ETF",
      customAssetName: "NVDA",
      positionMode: "Whole Units",
      direction: "Long",
      setupType: "Range Breakout",
      entry: 850,
      stop: 840,
      target: 880,
      positionSize: 1,
      riskAmount: 2.5,
      rr: 3,
      status: "Stopped Out",
      exitPrice: 840,
      resultAmount: -2.5,
      resultR: -1,
      notes: "Demo losing trade",
      emotion: "Calm",
      ruleBreak: false,
      followedSystem: true
    },
    {
      id: "demo3",
      date: todayISO(),
      asset: "Custom",
      customAssetName: "Gold",
      positionMode: "Fractional",
      direction: "Short",
      setupType: "Liquidity Sweep",
      entry: 2150,
      stop: 2165,
      target: 2105,
      positionSize: 0.5,
      riskAmount: 2.5,
      rr: 3,
      status: "Manual Exit",
      exitPrice: 2120,
      resultAmount: 5,
      resultR: 2,
      notes: "Demo manual exit",
      emotion: "Focused",
      ruleBreak: false,
      followedSystem: true
    }
  ];
}

export default function UniversalSwingRiskAssistantV2() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [accountBalance, setAccountBalance] = useState(DEFAULT_SETTINGS.accountBalance);
  const [riskPerTradePct, setRiskPerTradePct] = useState(DEFAULT_SETTINGS.riskPerTradePct);
  const [maxDailyLossPct, setMaxDailyLossPct] = useState(DEFAULT_SETTINGS.maxDailyLossPct);
  const [maxWeeklyLossPct, setMaxWeeklyLossPct] = useState(DEFAULT_SETTINGS.maxWeeklyLossPct);
  const [maxOpenRiskPct, setMaxOpenRiskPct] = useState(DEFAULT_SETTINGS.maxOpenRiskPct);

  const [assetPrice, setAssetPrice] = useState(68000);
  const [assetPriceLoading, setAssetPriceLoading] = useState(false);
  const [assetPriceError, setAssetPriceError] = useState("");
  const [lastPriceUpdate, setLastPriceUpdate] = useState("");
  const [livePriceEnabled, setLivePriceEnabled] = useState(true);
  const [priceFetchFailCount, setPriceFetchFailCount] = useState(0);
  const [dailyTrend, setDailyTrend] = useState("Bullish");
  const [marketZone, setMarketZone] = useState("Area of interest");

  const [asset, setAsset] = useState<AssetType>(DEFAULT_SETTINGS.asset);
  const [customAssetName, setCustomAssetName] = useState(DEFAULT_SETTINGS.customAssetName);
  const [positionMode, setPositionMode] = useState<PositionMode>(DEFAULT_SETTINGS.positionMode);

  // Auto-suggest position mode based on asset type
  useEffect(() => {
    if (asset === "BTC" || asset === "ETH") {
      setPositionMode("Fractional");
    }
    if (asset === "Stock / ETF") {
      setPositionMode("Whole Units");
    }
  }, [asset]);
  const [direction, setDirection] = useState<Direction>(DEFAULT_SETTINGS.direction);
  const [setupType, setSetupType] = useState<SetupType>(DEFAULT_SETTINGS.setupType);
  const [entry, setEntry] = useState(68000);
  const [stop, setStop] = useState(66500);
  const [target, setTarget] = useState(71000);
  const [tradeDate, setTradeDate] = useState(DEFAULT_SETTINGS.tradeDate);
  const [plannerNotes, setPlannerNotes] = useState("");
  const [emotion, setEmotion] = useState(DEFAULT_SETTINGS.emotion);
  const [targetMode, setTargetMode] = useState<TargetMode>(DEFAULT_SETTINGS.targetMode);

  const [checkTrendValid, setCheckTrendValid] = useState(false);
  const [checkSetupValid, setCheckSetupValid] = useState(false);
  const [checkStopSet, setCheckStopSet] = useState(false);
  const [checkTargetSet, setCheckTargetSet] = useState(false);
  const [checkCalm, setCheckCalm] = useState(false);
  const [followedSystem, setFollowedSystem] = useState(true);

  const [journal, setJournal] = useState<JournalTrade[]>([]);
  const [manualExitPrices, setManualExitPrices] = useState<Record<string, string>>({});
  const [exportJsonPreview, setExportJsonPreview] = useState("");
  const [isLoggingTrade, setIsLoggingTrade] = useState(false);

  function clearJournal() {
    setJournal([]);
    setManualExitPrices({});
  }

  function loadTradeToPlanner(trade: JournalTrade) {
    setAsset(trade.asset);
    setCustomAssetName(trade.customAssetName || "");
    setPositionMode(trade.positionMode);
    setDirection(trade.direction);
    setSetupType(trade.setupType);
    setEntry(trade.entry);
    setStop(trade.stop);
    setTarget(trade.target);
    setEmotion(trade.emotion);
    setTradeDate(trade.date);
    setPlannerNotes(trade.notes || "");
    setFollowedSystem(trade.followedSystem);
    setActiveTab("planner");
  }

  function deleteTrade(id: string) {
    setJournal((prev) => prev.filter((trade) => trade.id !== id));
    setManualExitPrices((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  function buildExportPayload() {
    return {
      exportedAt: new Date().toISOString(),
      app: "Swing Trade Risk Assistant",
      version: "Live",
      trades: journal,
    };
  }

  function exportJournal() {
    const exportPayload = buildExportPayload();
    const json = JSON.stringify(exportPayload, null, 2);
    setExportJsonPreview(json);

    try {
      const blob = new Blob([json], { type: "application/json" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `usra-v2-journal-${todayISO()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Journal download failed", error);
    }
  }

  function importJournal(file: File) {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(String(event.target?.result));
        if (parsed?.trades && Array.isArray(parsed.trades)) {
          setJournal(parsed.trades);
        } else {
          alert("Invalid journal file format");
        }
      } catch (err) {
        alert("Failed to import journal file");
      }
    };
    reader.readAsText(file);
  }

  async function copyExportJson() {
    const json = exportJsonPreview || JSON.stringify(buildExportPayload(), null, 2);
    setExportJsonPreview(json);
    try {
      await navigator.clipboard.writeText(json);
    } catch (error) {
      console.error("Clipboard copy failed", error);
    }
  }

  function resetControlPanelDefaults() {
    setAccountBalance(DEFAULT_SETTINGS.accountBalance);
    setRiskPerTradePct(DEFAULT_SETTINGS.riskPerTradePct);
    setMaxDailyLossPct(DEFAULT_SETTINGS.maxDailyLossPct);
    setMaxWeeklyLossPct(DEFAULT_SETTINGS.maxWeeklyLossPct);
    setMaxOpenRiskPct(DEFAULT_SETTINGS.maxOpenRiskPct);
    setLivePriceEnabled(true);
    setPriceFetchFailCount(0);
    setAssetPriceError("");
  }

  function resetRuleChecker() {
    setCheckTrendValid(false);
    setCheckSetupValid(false);
    setCheckStopSet(false);
    setCheckTargetSet(false);
    setCheckCalm(false);
  }

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<PersistedSettings>;
      if (typeof saved.accountBalance === "number") setAccountBalance(saved.accountBalance);
      if (typeof saved.riskPerTradePct === "number") setRiskPerTradePct(saved.riskPerTradePct);
      if (typeof saved.maxDailyLossPct === "number") setMaxDailyLossPct(saved.maxDailyLossPct);
      if (typeof saved.maxWeeklyLossPct === "number") setMaxWeeklyLossPct(saved.maxWeeklyLossPct);
      if (typeof saved.maxOpenRiskPct === "number") setMaxOpenRiskPct(saved.maxOpenRiskPct);
      if (saved.asset === "BTC" || saved.asset === "ETH" || saved.asset === "Stock / ETF" || saved.asset === "Custom") setAsset(saved.asset);
      if (typeof saved.customAssetName === "string") setCustomAssetName(saved.customAssetName);
      if (saved.positionMode === "Fractional" || saved.positionMode === "Whole Units") setPositionMode(saved.positionMode);
      if (saved.direction === "Long" || saved.direction === "Short") setDirection(saved.direction);
      if (saved.setupType) setSetupType(saved.setupType as SetupType);
      if (typeof saved.tradeDate === "string") setTradeDate(saved.tradeDate);
      if (typeof saved.emotion === "string") setEmotion(saved.emotion);
      if (saved.targetMode === "manual" || saved.targetMode === "2R" || saved.targetMode === "3R") setTargetMode(saved.targetMode);
      if (Array.isArray(saved.journal)) setJournal([]);
    } catch (error) {
      console.error("Failed to load saved assistant data", error);
    }
  }, []);

  useEffect(() => {
    const payload: PersistedSettings = {
      accountBalance,
      riskPerTradePct,
      maxDailyLossPct,
      maxWeeklyLossPct,
      maxOpenRiskPct,
      asset,
      customAssetName,
      positionMode,
      direction,
      setupType,
      tradeDate,
      emotion,
      targetMode,
      journal,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [accountBalance, riskPerTradePct, maxDailyLossPct, maxWeeklyLossPct, maxOpenRiskPct, asset, customAssetName, positionMode, direction, setupType, tradeDate, emotion, targetMode, journal]);

  async function refreshAssetPrice() {
    if (!livePriceEnabled) return;
    if (asset === "Stock / ETF" || asset === "Custom") {
      setAssetPriceError("Auto price is only available for BTC and ETH right now. Use manual mode for other assets.");
      return;
    }
    setAssetPriceLoading(true);
    setAssetPriceError("");
    try {
      const livePrice = await fetchAssetPriceGBP(asset);
      setAssetPrice(livePrice);
      setLastPriceUpdate(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      setPriceFetchFailCount(0);
    } catch {
      const nextFailCount = priceFetchFailCount + 1;
      setPriceFetchFailCount(nextFailCount);
      if (nextFailCount >= 3) {
        setLivePriceEnabled(false);
        setAssetPriceError("Live price feed paused after repeated fetch failures. Switch to Manual mode or try Refresh later.");
      } else {
        setAssetPriceError("Live price unavailable. Using last known price.");
      }
    } finally {
      setAssetPriceLoading(false);
    }
  }

  useEffect(() => {
    refreshAssetPrice();
  }, [asset]);

  useEffect(() => {
    if (!livePriceEnabled) return;
    if (asset === "Stock / ETF" || asset === "Custom") return;
    const intervalId = window.setInterval(() => {
      refreshAssetPrice();
    }, 60000);
    return () => window.clearInterval(intervalId);
  }, [livePriceEnabled, asset, priceFetchFailCount]);

  const allowedRiskAmount = useMemo(() => accountBalance * (riskPerTradePct / 100), [accountBalance, riskPerTradePct]);
  const dailyLossLimit = useMemo(() => accountBalance * (maxDailyLossPct / 100), [accountBalance, maxDailyLossPct]);
  const weeklyLossLimit = useMemo(() => accountBalance * (maxWeeklyLossPct / 100), [accountBalance, maxWeeklyLossPct]);
  const maxOpenRiskAmount = useMemo(() => accountBalance * (maxOpenRiskPct / 100), [accountBalance, maxOpenRiskPct]);

  useEffect(() => {
    const stopDistanceForMode = Math.abs(entry - stop);
    if (targetMode === "manual" || stopDistanceForMode <= 0 || !Number.isFinite(entry) || !Number.isFinite(stop)) return;

    const multiplier = targetMode === "2R" ? 2 : 3;
    const nextTarget = direction === "Long"
      ? entry + stopDistanceForMode * multiplier
      : entry - stopDistanceForMode * multiplier;

    if (Number.isFinite(nextTarget)) {
      setTarget(Number(nextTarget.toFixed(2)));
    }
  }, [entry, stop, direction, targetMode]);

  useEffect(() => {
    resetRuleChecker();
  }, [asset, customAssetName, positionMode, tradeDate, direction, setupType, emotion, targetMode, entry, stop, target, plannerNotes, followedSystem]);

  const stopDistance = Math.abs(entry - stop);
  const targetDistance = Math.abs(target - entry);
  const rr = stopDistance > 0 ? targetDistance / stopDistance : 0;
  const rawPositionSize = stopDistance > 0 ? allowedRiskAmount / stopDistance : 0;
  const positionSize = positionMode === "Whole Units" ? Math.floor(rawPositionSize) : rawPositionSize;
  const positionValue = positionSize * entry;
  const positionExposurePct = accountBalance > 0 ? (positionValue / accountBalance) * 100 : 0;
  const stopMovePct = entry > 0 ? (stopDistance / entry) * 100 : 0;

  const openTrades = journal.filter((t) => t.status === "Open");
  const currentOpenRisk = openTrades.reduce((sum, t) => sum + t.riskAmount, 0);
  const projectedOpenRisk = currentOpenRisk + allowedRiskAmount;

  const todayTrades = journal.filter((t) => t.date === tradeDate);
  const currentDailyLoss = todayTrades.filter((t) => t.resultAmount < 0).reduce((sum, t) => sum + Math.abs(t.resultAmount), 0);
  const currentWeeklyLoss = journal.filter((t) => t.resultAmount < 0).reduce((sum, t) => sum + Math.abs(t.resultAmount), 0);

  const passChecks = [
    { label: "Asset selected", pass: asset !== "Custom" || customAssetName.trim().length > 0 },
    { label: "Trend confirmed", pass: checkTrendValid },
    { label: "Setup valid", pass: checkSetupValid },
    { label: "Stop loss entered", pass: checkStopSet && stop > 0 },
    { label: "Target entered", pass: checkTargetSet && target > 0 },
    { label: "R:R at least 2:1", pass: rr >= 2 },
    { label: "Open risk within limit", pass: projectedOpenRisk <= maxOpenRiskAmount },
    { label: "Daily loss limit not breached", pass: currentDailyLoss < dailyLossLimit },
    { label: "Emotional state acceptable", pass: checkCalm },
  ];

  if (positionMode === "Whole Units") {
    passChecks.push({ label: "Position size is at least 1 unit", pass: positionSize >= 1 });
  }

  const failedChecks = passChecks.filter((c) => !c.pass);
  const tradePasses = failedChecks.length === 0;

  const riskHeat = useMemo(() => {
    if (currentDailyLoss >= dailyLossLimit || currentWeeklyLoss >= weeklyLossLimit) {
      return { label: "STOP TRADING", tone: "text-rose-600", note: "Loss limit breached. Pause and review before taking another trade." };
    }
    if (currentOpenRisk >= maxOpenRiskAmount * 0.9 || failedChecks.length >= 3) {
      return { label: "HIGH RISK", tone: "text-amber-600", note: "Risk is elevated. Tighten selection and avoid adding exposure." };
    }
    if (currentOpenRisk >= maxOpenRiskAmount * 0.5 || failedChecks.length > 0) {
      return { label: "MODERATE", tone: "text-yellow-600", note: "Conditions are acceptable but not ideal. Stay selective." };
    }
    return { label: "SAFE", tone: "text-emerald-600", note: "Risk is controlled and limits are comfortably intact." };
  }, [currentDailyLoss, dailyLossLimit, currentWeeklyLoss, weeklyLossLimit, currentOpenRisk, maxOpenRiskAmount, failedChecks.length]);

  const setupStats = useMemo(() => {
    const map: Record<string, { trades: number; pnl: number; r: number }> = {};
    journal.forEach((t) => {
      if (t.status === "Open") return;
      if (!map[t.setupType]) map[t.setupType] = { trades: 0, pnl: 0, r: 0 };
      map[t.setupType].trades += 1;
      map[t.setupType].pnl += t.resultAmount;
      map[t.setupType].r += t.resultR;
    });
    return map;
  }, [journal]);

  const longShortStats = useMemo(() => {
    const stats = { Long: { trades: 0, pnl: 0, r: 0 }, Short: { trades: 0, pnl: 0, r: 0 } };
    journal.forEach((t) => {
      if (t.status === "Open") return;
      stats[t.direction].trades += 1;
      stats[t.direction].pnl += t.resultAmount;
      stats[t.direction].r += t.resultR;
    });
    return stats;
  }, [journal]);

  const equityCurveData = useMemo(() => {
    const closedTrades = [...journal]
      .filter((t) => t.status !== "Open")
      .sort((a, b) => `${a.date}-${a.id}`.localeCompare(`${b.date}-${b.id}`));

    let runningEquity = 0;
    return closedTrades.map((trade, index) => {
      runningEquity += trade.resultAmount;
      return {
        index: index + 1,
        date: trade.date,
        equity: Number(runningEquity.toFixed(2)),
        pnl: Number(trade.resultAmount.toFixed(2)),
        setup: trade.setupType,
        asset: trade.customAssetName?.trim() || trade.asset,
      };
    });
  }, [journal]);

  const setupAssetStats = useMemo(() => {
    const map: Record<string, Record<string, { trades: number; r: number }>> = {};
    journal.forEach((t) => {
      if (t.status === "Open") return;
      const assetName = t.customAssetName?.trim() || t.asset;
      if (!map[t.setupType]) map[t.setupType] = {};
      if (!map[t.setupType][assetName]) map[t.setupType][assetName] = { trades: 0, r: 0 };
      map[t.setupType][assetName].trades += 1;
      map[t.setupType][assetName].r += t.resultR;
    });
    return map;
  }, [journal]);

  const stats = useMemo(() => {
    const closed = journal.filter((t) => t.status !== "Open");
    const wins = closed.filter((t) => t.resultAmount > 0);
    const losses = closed.filter((t) => t.resultAmount < 0);
    const totalPnL = closed.reduce((sum, t) => sum + t.resultAmount, 0);
    const avgWin = wins.length ? wins.reduce((sum, t) => sum + t.resultAmount, 0) / wins.length : 0;
    const avgLoss = losses.length ? losses.reduce((sum, t) => sum + t.resultAmount, 0) / losses.length : 0;
    const avgR = closed.length ? closed.reduce((sum, t) => sum + t.resultR, 0) / closed.length : 0;
    const ruleBreaks = journal.filter((t) => t.ruleBreak).length;
    const systemFollowCount = journal.filter((t) => t.followedSystem).length;

    let equity = 0;
    let peak = 0;
    let maxDrawdown = 0;
    for (const t of closed) {
      equity += t.resultAmount;
      peak = Math.max(peak, equity);
      maxDrawdown = Math.min(maxDrawdown, equity - peak);
    }

    return {
      totalTrades: journal.length,
      closedTrades: closed.length,
      winRate: closed.length ? (wins.length / closed.length) * 100 : 0,
      totalPnL,
      avgWin,
      avgLoss,
      avgR,
      ruleBreaks,
      systemFollowCount,
      maxDrawdown,
    };
  }, [journal]);

  const disciplineScore = useMemo(() => {
    if (journal.length === 0) return 0;
    const systemFollowRate = (stats.systemFollowCount / journal.length) * 100;
    const ruleBreakPenalty = stats.ruleBreaks * 5;
    const score = Math.max(0, Math.min(100, systemFollowRate - ruleBreakPenalty));
    return Math.round(score);
  }, [journal, stats]);

  const bestSetup = useMemo(() => {
    const entries = Object.entries(setupStats);
    if (entries.length === 0) return null;
    const ranked = entries
      .map(([name, data]) => ({
        name,
        trades: data.trades,
        avgR: data.trades ? data.r / data.trades : 0,
        totalR: data.r,
      }))
      .filter((s) => s.trades > 0)
      .sort((a, b) => b.avgR - a.avgR);
    return ranked[0] || null;
  }, [setupStats]);


  function addTradeToJournal() {
    if (isLoggingTrade || !tradePasses || !Number.isFinite(entry) || !Number.isFinite(stop) || !Number.isFinite(target)) return;
    if (entry <= 0 || stop <= 0 || target <= 0) return;
    if (positionMode === "Whole Units" && positionSize < 1) return;

    const duplicateOpenTrade = journal.some((t) =>
      t.status === "Open" &&
      t.asset === asset &&
      (t.customAssetName || "") === (customAssetName || "") &&
      t.direction === direction &&
      t.setupType === setupType &&
      t.entry === entry &&
      t.stop === stop &&
      t.target === target
    );
    if (duplicateOpenTrade) return;

    setIsLoggingTrade(true);
    const newTrade: JournalTrade = {
      id: crypto.randomUUID(),
      date: tradeDate,
      asset,
      customAssetName,
      positionMode,
      direction,
      setupType,
      entry,
      stop,
      target,
      positionSize,
      riskAmount: allowedRiskAmount,
      rr,
      status: "Open",
      resultAmount: 0,
      resultR: 0,
      notes: plannerNotes,
      emotion,
      ruleBreak: !tradePasses,
      followedSystem,
    };
    setJournal((prev) => [newTrade, ...prev]);
    setPlannerNotes("");
    window.setTimeout(() => setIsLoggingTrade(false), 500);
  }

  function closeTrade(id: string, status: JournalTrade["status"]) {
    setJournal((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        let resultAmount = 0;
        let exitPrice: number | undefined = t.exitPrice;
        if (status === "Target Hit") {
          resultAmount = t.riskAmount * t.rr;
          exitPrice = t.target;
        }
        if (status === "Stopped Out") {
          resultAmount = -t.riskAmount;
          exitPrice = t.stop;
        }
        if (status === "Break Even") {
          resultAmount = 0;
          exitPrice = t.entry;
        }
        const resultR = t.riskAmount > 0 ? resultAmount / t.riskAmount : 0;
        return { ...t, status, exitPrice, resultAmount, resultR };
      })
    );
  }

  function closeTradeWithManualExit(id: string) {
    const rawPrice = manualExitPrices[id];
    const exitPrice = Number(rawPrice);
    if (!Number.isFinite(exitPrice) || exitPrice <= 0) return;

    setJournal((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const stopDistanceForTrade = Math.abs(t.entry - t.stop);
        if (stopDistanceForTrade <= 0) return t;
        const priceMove = t.direction === "Long" ? exitPrice - t.entry : t.entry - exitPrice;
        const resultR = priceMove / stopDistanceForTrade;
        const resultAmount = resultR * t.riskAmount;
        return { ...t, status: "Manual Exit", exitPrice, resultAmount, resultR };
      })
    );

    setManualExitPrices((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  const assetDisplayName = asset === "Custom" ? (customAssetName.trim() || "Custom") : asset;
  const todayOpenTrades = journal.filter((t) => t.date === tradeDate && t.status === "Open");
  const guardrailClass = riskHeat.tone.includes("rose") ? "border-rose-200 bg-rose-50 text-rose-700" : riskHeat.tone.includes("amber") ? "border-amber-200 bg-amber-50 text-amber-700" : riskHeat.tone.includes("yellow") ? "border-yellow-200 bg-yellow-50 text-yellow-700" : "border-emerald-200 bg-emerald-50 text-emerald-700";

  return (
    <div className="min-h-screen bg-slate-50 p-4 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Swing Trade Risk Assistant</h1>
            <p className="text-sm text-slate-600">Multi-asset basic • desktop-first • swing trading • risk-first workflow • saved locally</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="rounded-full px-3 py-1">Live</Badge>
            <Badge className="rounded-full px-3 py-1"><CandlestickChart className="mr-1 h-3.5 w-3.5" /> {assetDisplayName}</Badge>
          </div>
        </div>

        <Card className="rounded-2xl shadow-sm">
          <CardContent className="grid gap-4 p-4 md:grid-cols-4">
            <div>
              <div className="text-xs uppercase tracking-wide text-slate-500">Today</div>
              <div className="mt-1 text-2xl font-bold">{todayTrades.length}</div>
              <div className="text-sm text-slate-500">Trades logged today</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-slate-500">Daily loss used</div>
              <div className="mt-1 text-2xl font-bold">{fmtCurrency(currentDailyLoss)}</div>
              <div className="text-sm text-slate-500">of {fmtCurrency(dailyLossLimit)} daily limit</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-slate-500">Open trades</div>
              <div className="mt-1 text-2xl font-bold">{todayOpenTrades.length}</div>
              <div className="text-sm text-slate-500">Current live positions today</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wide text-slate-500">Discipline score</div>
              <div className="mt-1 text-2xl font-bold">{disciplineScore}/100</div>
              <div className="text-sm text-slate-500">Stay consistent with your rules</div>
            </div>
          </CardContent>
        </Card>

        <div className={`rounded-2xl border px-4 py-3 ${guardrailClass}`}>
          <div className="text-sm font-semibold">{riskHeat.label === "SAFE" ? "Trading allowed" : riskHeat.label === "MODERATE" ? "Caution before new trades" : riskHeat.label === "HIGH RISK" ? "Reduce size or avoid new exposure" : "Pause trading"}</div>
          <div className="mt-1 text-sm opacity-90">{riskHeat.note}</div>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="grid h-auto w-full grid-cols-2 gap-2 rounded-2xl bg-transparent p-0 md:grid-cols-4">
            <TabsTrigger value="dashboard" className="rounded-2xl border bg-white py-3">Dashboard</TabsTrigger>
            <TabsTrigger value="planner" className="rounded-2xl border bg-white py-3">Trade Planner</TabsTrigger>
            <TabsTrigger value="journal" className="rounded-2xl border bg-white py-3">Journal</TabsTrigger>
            <TabsTrigger value="review" className="rounded-2xl border bg-white py-3">Review</TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-slate-600"><Wallet className="h-4 w-4" /> Account Balance</CardTitle></CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{fmtCurrency(accountBalance)}</div>
                  <p className="mt-1 text-sm text-slate-500">Risk per trade: {riskPerTradePct}% ({fmtCurrency(allowedRiskAmount)})</p>
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-slate-600"><CandlestickChart className="h-4 w-4" /> Asset Price</CardTitle></CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{fmtCurrency(assetPrice)}</div>
                  <div className="mt-1 flex items-center gap-2 text-sm text-slate-500">
                    <span>{assetDisplayName} • Daily trend: {dailyTrend}</span>
                    {livePriceEnabled ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{assetPriceError || (lastPriceUpdate ? `Last updated ${lastPriceUpdate}` : "Fetching live price...")}</p>
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-slate-600"><ShieldAlert className="h-4 w-4" /> Open Risk</CardTitle></CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">{fmtCurrency(currentOpenRisk)}</div>
                  <p className="mt-1 text-sm text-slate-500">Limit: {fmtCurrency(maxOpenRiskAmount)}</p>
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm font-medium text-slate-600"><AlertTriangle className="h-4 w-4" /> Risk Status</CardTitle></CardHeader>
                <CardContent>
                  <div className={`text-2xl font-bold ${riskHeat.tone}`}>{riskHeat.label}</div>
                  <p className="mt-1 text-sm text-slate-500">Market zone: {marketZone}</p>
                  <p className="mt-1 text-xs text-slate-500">{riskHeat.note}</p>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="rounded-2xl shadow-sm lg:col-span-2">
                <CardHeader>
                  <div className="flex items-center justify-between gap-3">
                    <CardTitle>Control Panel</CardTitle>
                    <Button type="button" variant="outline" className="rounded-xl" onClick={resetControlPanelDefaults}>Reset Defaults</Button>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <div className="space-y-2"><Label>Account Balance (£)</Label><Input type="number" value={accountBalance} onChange={(e) => setAccountBalance(Number(e.target.value))} /></div>
                  <div className="space-y-2"><Label>Risk Per Trade (%)</Label><Input type="number" value={riskPerTradePct} onChange={(e) => setRiskPerTradePct(Number(e.target.value))} /></div>
                  <div className="space-y-2"><Label>Max Open Risk (%)</Label><Input type="number" value={maxOpenRiskPct} onChange={(e) => setMaxOpenRiskPct(Number(e.target.value))} /></div>
                  <div className="space-y-2"><Label>Max Daily Loss (%)</Label><Input type="number" value={maxDailyLossPct} onChange={(e) => setMaxDailyLossPct(Number(e.target.value))} /></div>
                  <div className="space-y-2"><Label>Max Weekly Loss (%)</Label><Input type="number" value={maxWeeklyLossPct} onChange={(e) => setMaxWeeklyLossPct(Number(e.target.value))} /></div>
                  <div className="space-y-2">
                    <Label>Live Price Feed</Label>
                    <div className="flex gap-2">
                      <Button type="button" variant={livePriceEnabled ? "default" : "outline"} className="rounded-xl" onClick={() => { setLivePriceEnabled(true); setPriceFetchFailCount(0); setAssetPriceError(""); }}>Live On</Button>
                      <Button type="button" variant={!livePriceEnabled ? "default" : "outline"} className="rounded-xl" onClick={() => setLivePriceEnabled(false)}>Manual</Button>
                      <Button type="button" variant="outline" className="rounded-xl" onClick={refreshAssetPrice} disabled={assetPriceLoading || !livePriceEnabled || asset === "Stock / ETF" || asset === "Custom"}>
                        <RefreshCw className={`mr-2 h-4 w-4 ${assetPriceLoading ? "animate-spin" : ""}`} /> Refresh
                      </Button>
                    </div>
                  </div>
                  {(!livePriceEnabled || asset === "Stock / ETF" || asset === "Custom") && (
                    <div className="space-y-2"><Label>Manual Asset Price (£)</Label><Input type="number" value={assetPrice} onChange={(e) => setAssetPrice(Number(e.target.value))} /></div>
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader><CardTitle>Quick Limits</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between"><span>Allowed risk / trade</span><strong>{fmtCurrency(allowedRiskAmount)}</strong></div>
                  <div className="flex items-center justify-between"><span>Daily loss limit</span><strong>{fmtCurrency(dailyLossLimit)}</strong></div>
                  <div className="flex items-center justify-between"><span>Weekly loss limit</span><strong>{fmtCurrency(weeklyLossLimit)}</strong></div>
                  <div className="flex items-center justify-between"><span>Open risk limit</span><strong>{fmtCurrency(maxOpenRiskAmount)}</strong></div>
                  <div className="rounded-xl bg-slate-100 p-3 text-slate-600">This universal version keeps the same workflow as V1, but can handle crypto, stocks, ETFs, and custom assets.</div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="planner" className="space-y-4">
            <div className="grid gap-4 xl:grid-cols-3">
              <Card className="rounded-2xl shadow-sm xl:col-span-2">
                <CardHeader><CardTitle>Trade Planner</CardTitle></CardHeader>
                <CardContent className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2"><Label>Date</Label><Input type="date" value={tradeDate} onChange={(e) => setTradeDate(e.target.value)} /></div>
                  <div className="space-y-2">
                    <Label>Asset</Label>
                    <Select value={asset} onValueChange={(value: AssetType) => setAsset(value)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="BTC">BTC</SelectItem>
                        <SelectItem value="ETH">ETH</SelectItem>
                        <SelectItem value="Stock / ETF">Stock / ETF</SelectItem>
                        <SelectItem value="Custom">Custom</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {(asset === "Custom" || asset === "Stock / ETF") && (
                    <div className="space-y-2 md:col-span-2"><Label>Custom Asset Name</Label><Input value={customAssetName} onChange={(e) => setCustomAssetName(e.target.value)} placeholder={asset === "Stock / ETF" ? "e.g. AAPL, TSLA, SPY" : "e.g. Gold, Oil, DAX"} /></div>
                  )}
                  <div className="space-y-2">
                    <Label>Position Mode</Label>
                    <Select value={positionMode} onValueChange={(value: PositionMode) => setPositionMode(value)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Fractional">Fractional</SelectItem>
                        <SelectItem value="Whole Units">Whole Units</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Direction</Label>
                    <Select value={direction} onValueChange={(value: Direction) => setDirection(value)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Long">Long</SelectItem>
                        <SelectItem value="Short">Short</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Setup Type</Label>
                    <Select value={setupType} onValueChange={(value: SetupType) => setSetupType(value)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Trend Pullback">Trend Pullback</SelectItem>
                        <SelectItem value="Range Breakout">Range Breakout</SelectItem>
                        <SelectItem value="Support/Resistance Reversal">Support / Resistance Reversal</SelectItem>
                        <SelectItem value="Liquidity Sweep">Liquidity Sweep</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2"><Label>Emotional State</Label><Input value={emotion} onChange={(e) => setEmotion(e.target.value)} placeholder="Calm" /></div>
                  <div className="space-y-2">
                    <Label>Target Mode</Label>
                    <Select value={targetMode} onValueChange={(value: TargetMode) => setTargetMode(value)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="manual">Manual</SelectItem>
                        <SelectItem value="2R">Auto (2R)</SelectItem>
                        <SelectItem value="3R">Auto (3R)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>System Followed?</Label>
                    <Select value={followedSystem ? "yes" : "no"} onValueChange={(value) => setFollowedSystem(value === "yes") }>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="yes">Yes</SelectItem>
                        <SelectItem value="no">No</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2"><Label>Entry (£)</Label><Input type="number" value={entry} onChange={(e) => setEntry(Number(e.target.value))} /></div>
                  <div className="space-y-2"><Label>Stop (£)</Label><Input type="number" value={stop} onChange={(e) => setStop(Number(e.target.value))} /></div>
                  <div className="space-y-2">
                    <Label>Target (£)</Label>
                    <Input type="number" value={target} onChange={(e) => setTarget(Number(e.target.value))} disabled={targetMode !== "manual"} />
                    {targetMode !== "manual" && <p className="text-xs text-slate-500">Target is being auto-calculated from Entry + Stop using {targetMode} mode.</p>}
                  </div>
                  <div className="space-y-2 md:col-span-2"><Label>Setup Notes</Label><Textarea value={plannerNotes} onChange={(e) => setPlannerNotes(e.target.value)} placeholder="Why this trade, where is the level, what confirms the setup..." /></div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader><CardTitle>Calculated Output</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between"><span>Allowed risk</span><strong>{fmtCurrency(allowedRiskAmount)}</strong></div>
                  <div className="flex justify-between"><span>Stop distance</span><strong>{fmtCurrency(stopDistance)}</strong></div>
                  <div className="flex justify-between"><span>Stop move</span><strong>{fmtNumber(stopMovePct)}%</strong></div>
                  <div className="flex justify-between"><span>Position size (units)</span><strong>{positionMode === "Whole Units" ? fmtNumber(positionSize, 0) : fmtNumber(positionSize, 6)}</strong></div>
                  <div className="flex justify-between"><span>Position value</span><strong>{fmtCurrency(positionValue)}</strong></div>
                  <div className="flex justify-between"><span>Account exposure</span><strong>{fmtNumber(positionExposurePct)}%</strong></div>
                  <div className="flex justify-between"><span>Reward : Risk</span><strong>{fmtNumber(rr)}</strong></div>
                  <div className="flex justify-between"><span>Target mode</span><strong>{targetMode === "manual" ? "Manual" : `Auto ${targetMode}`}</strong></div>
                  <div className="flex justify-between"><span>Position mode</span><strong>{positionMode}</strong></div>
                  <div className="rounded-xl bg-slate-100 p-3 text-slate-600">This planner uses the same core engine as V1, but with asset-neutral labels and optional whole-unit sizing.</div>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
              <Card className="rounded-2xl shadow-sm xl:col-span-2">
                <CardHeader>
                  <div className="flex items-center justify-between gap-3">
                    <CardTitle>Rule Checker</CardTitle>
                    <Button type="button" variant="outline" className="rounded-xl" onClick={resetRuleChecker}>Clear Checks</Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="flex items-center gap-2 rounded-xl border p-3 text-sm"><input type="checkbox" checked={checkTrendValid} onChange={(e) => setCheckTrendValid(e.target.checked)} /> Trend confirmed</label>
                    <label className="flex items-center gap-2 rounded-xl border p-3 text-sm"><input type="checkbox" checked={checkSetupValid} onChange={(e) => setCheckSetupValid(e.target.checked)} /> Setup valid</label>
                    <label className="flex items-center gap-2 rounded-xl border p-3 text-sm"><input type="checkbox" checked={checkStopSet} onChange={(e) => setCheckStopSet(e.target.checked)} /> Stop entered correctly</label>
                    <label className="flex items-center gap-2 rounded-xl border p-3 text-sm"><input type="checkbox" checked={checkTargetSet} onChange={(e) => setCheckTargetSet(e.target.checked)} /> Target entered correctly</label>
                    <label className="flex items-center gap-2 rounded-xl border p-3 text-sm md:col-span-2"><input type="checkbox" checked={checkCalm} onChange={(e) => setCheckCalm(e.target.checked)} /> Calm and not forcing the trade</label>
                  </div>
                  <div className="grid gap-2">
                    {passChecks.map((item) => (
                      <div key={item.label} className="flex items-center justify-between rounded-xl border px-3 py-2 text-sm">
                        <span>{item.label}</span>
                        {item.pass ? <span className="flex items-center gap-1 text-emerald-600"><CheckCircle2 className="h-4 w-4" /> Pass</span> : <span className="flex items-center gap-1 text-amber-600"><AlertTriangle className="h-4 w-4" /> Fail</span>}
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader><CardTitle>Decision</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div className={`rounded-2xl p-4 text-sm ${tradePasses ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>
                    <div className="text-lg font-semibold">{tradePasses ? "Trade valid" : "Trade blocked"}</div>
                    <p className="mt-1">{tradePasses ? "Setup passes current V2 rules. You can place the trade manually and log it below." : failedChecks.map((f) => f.label).join(" • ")}</p>
                  </div>
                  <Button className="w-full rounded-2xl" onClick={addTradeToJournal} disabled={isLoggingTrade || !tradePasses || (positionMode === "Whole Units" && positionSize < 1)}>
                    {isLoggingTrade ? "Logging..." : "Log As Open Trade"}
                  </Button>
                  <p className="text-xs text-slate-500">Any change to the planner resets the rule checks, so the trade must be re-validated manually before logging.</p>
                  <p className="text-xs text-slate-500">V2 keeps the same manual execution workflow as V1.</p>
                  {!tradePasses && <p className="text-xs text-amber-600">Trade logging is disabled until all rule checks pass.</p>}
                  {positionMode === "Whole Units" && positionSize < 1 && <p className="text-xs text-amber-600">Whole-unit mode needs at least 1 unit to allow logging.</p>}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="journal" className="space-y-4">
            <Card className="rounded-2xl shadow-sm">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2"><BookOpen className="h-5 w-5" /> Trade Journal</CardTitle>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => setJournal(demoTrades())}>Load Demo Trades</Button>
                    <Button size="sm" variant="outline" onClick={clearJournal}>Clear Journal</Button>
                    <Button size="sm" variant="outline" onClick={exportJournal}>
                      <Download className="mr-2 h-4 w-4" /> Export Journal
                    </Button>
                    <Button size="sm" variant="outline" onClick={copyExportJson}>Copy Export JSON</Button>
                    <label className="inline-flex">
                      <input type="file" accept="application/json" className="hidden" onChange={(e)=>{const f=e.target.files?.[0]; if(f) importJournal(f);}} />
                      <span className="inline-flex items-center rounded-xl border px-3 text-sm cursor-pointer bg-white hover:bg-slate-50">Import Journal</span>
                    </label>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {exportJsonPreview && (
                  <div className="mb-4 rounded-2xl border bg-slate-50 p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="text-sm font-medium text-slate-700">Export Preview</div>
                      <Button size="sm" variant="outline" onClick={() => setExportJsonPreview("")}>Hide</Button>
                    </div>
                    <Textarea value={exportJsonPreview} readOnly className="min-h-[180px] font-mono text-xs" />
                  </div>
                )}
                {journal.length === 0 ? (
                  <div className="rounded-2xl border border-dashed p-10 text-center text-slate-500">No trades logged yet. Use Trade Planner to size a trade and log it here.</div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Asset</TableHead>
                        <TableHead>Setup</TableHead>
                        <TableHead>Entry</TableHead>
                        <TableHead>Stop</TableHead>
                        <TableHead>Target</TableHead>
                        <TableHead>Exit</TableHead>
                        <TableHead>Risk</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>System</TableHead>
                        <TableHead>Result</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {journal.map((trade) => (
                        <TableRow key={trade.id}>
                          <TableCell>{trade.date}</TableCell>
                          <TableCell>{trade.customAssetName?.trim() || trade.asset}</TableCell>
                          <TableCell>
                            <div className="font-medium">{trade.setupType}</div>
                            <div className="text-xs text-slate-500">{trade.direction} • {trade.positionMode} • {trade.emotion}</div>
                          </TableCell>
                          <TableCell>{fmtCurrency(trade.entry)}</TableCell>
                          <TableCell>{fmtCurrency(trade.stop)}</TableCell>
                          <TableCell>{fmtCurrency(trade.target)}</TableCell>
                          <TableCell>
                            {trade.status === "Open" ? (
                              <div className="flex min-w-[180px] gap-2">
                                <Input type="number" placeholder="Exit price" value={manualExitPrices[trade.id] ?? ""} onChange={(e) => setManualExitPrices((prev) => ({ ...prev, [trade.id]: e.target.value }))} className="h-8 rounded-xl" />
                                <Button size="sm" variant="outline" className="rounded-xl" onClick={() => closeTradeWithManualExit(trade.id)}>Close</Button>
                              </div>
                            ) : trade.exitPrice ? fmtCurrency(trade.exitPrice) : "—"}
                          </TableCell>
                          <TableCell>{fmtCurrency(trade.riskAmount)}</TableCell>
                          <TableCell>{trade.status}</TableCell>
                          <TableCell><Badge variant={trade.followedSystem ? "default" : "secondary"} className="rounded-full">{trade.followedSystem ? "Followed" : "Not followed"}</Badge></TableCell>
                          <TableCell className={trade.resultAmount > 0 ? "text-emerald-600" : trade.resultAmount < 0 ? "text-rose-600" : "text-slate-600"}>{trade.status === "Open" ? "—" : `${fmtCurrency(trade.resultAmount)} / ${fmtNumber(trade.resultR)}R`}</TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-2">
                              {trade.status === "Open" ? (
                                <>
                                  <Button size="sm" variant="outline" className="rounded-xl" onClick={() => closeTrade(trade.id, "Target Hit")}>Target</Button>
                                  <Button size="sm" variant="outline" className="rounded-xl" onClick={() => closeTrade(trade.id, "Stopped Out")}>Stopped</Button>
                                  <Button size="sm" variant="outline" className="rounded-xl" onClick={() => closeTrade(trade.id, "Break Even")}>B/E</Button>
                                </>
                              ) : (
                                <span className="text-xs text-slate-500 self-center">Closed</span>
                              )}
                              <Button size="sm" variant="outline" className="rounded-xl" onClick={() => loadTradeToPlanner(trade)}>Review</Button>
                              <Button size="sm" variant="outline" className="rounded-xl" onClick={() => deleteTrade(trade.id)}>Delete</Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="review" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <Card className="rounded-2xl shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-600">Total Trades</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{stats.totalTrades}</div></CardContent></Card>
              <Card className="rounded-2xl shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-600">Win Rate</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{fmtNumber(stats.winRate)}%</div></CardContent></Card>
              <Card className="rounded-2xl shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-600">Average R</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{fmtNumber(stats.avgR)}</div></CardContent></Card>
              <Card className="rounded-2xl shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-600">Rule Breaks</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{stats.ruleBreaks}</div></CardContent></Card>
              <Card className="rounded-2xl shadow-sm"><CardHeader className="pb-2"><CardTitle className="text-sm text-slate-600">System Followed</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{stats.systemFollowCount}</div></CardContent></Card>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="rounded-2xl shadow-sm lg:col-span-2">
                <CardHeader><CardTitle className="flex items-center gap-2"><TrendingUp className="h-5 w-5" /> Equity Curve</CardTitle></CardHeader>
                <CardContent>
                  {equityCurveData.length === 0 ? (
                    <div className="rounded-xl border border-dashed p-10 text-center text-slate-500">No closed trades yet. Close a few trades and your equity curve will appear here.</div>
                  ) : (
                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={equityCurveData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="index" tickLine={false} axisLine={false} />
                          <YAxis tickLine={false} axisLine={false} tickFormatter={(value) => `£${value}`} width={60} />
                          <Tooltip />
                          <Line type="monotone" dataKey="equity" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader><CardTitle className="flex items-center gap-2"><BarChart3 className="h-5 w-5" /> Performance Summary</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between"><span>Closed trades</span><strong>{stats.closedTrades}</strong></div>
                  <div className="flex justify-between"><span>Total P/L</span><strong className={stats.totalPnL >= 0 ? "text-emerald-600" : "text-rose-600"}>{fmtCurrency(stats.totalPnL)}</strong></div>
                  <div className="flex justify-between"><span>Average win</span><strong>{fmtCurrency(stats.avgWin)}</strong></div>
                  <div className="flex justify-between"><span>Average loss</span><strong>{fmtCurrency(stats.avgLoss)}</strong></div>
                  <div className="flex justify-between"><span>Max drawdown</span><strong className="text-rose-600">{fmtCurrency(stats.maxDrawdown)}</strong></div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader><CardTitle>Setup × Asset Performance</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {Object.keys(setupAssetStats).length === 0 ? (
                    <div className="rounded-xl bg-slate-100 p-3 text-slate-600">Close a few trades to see which setups work best on which assets.</div>
                  ) : (
                    Object.entries(setupAssetStats).map(([setup, assets]) => (
                      <div key={setup} className="rounded-xl border p-3 space-y-2">
                        <div className="font-medium text-slate-800">{setup}</div>
                        {Object.entries(assets).map(([assetName, data]) => {
                          const avgR = data.trades ? data.r / data.trades : 0;
                          return (
                            <div key={assetName} className="flex items-center justify-between text-slate-600">
                              <span>{assetName}</span>
                              <span>Trades: {data.trades}</span>
                              <span className={avgR >= 0 ? "text-emerald-600" : "text-rose-600"}>Avg {fmtNumber(avgR)}R</span>
                            </div>
                          );
                        })}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader><CardTitle>Setup Performance</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {Object.keys(setupStats).length === 0 ? (
                    <div className="rounded-xl bg-slate-100 p-3 text-slate-600">No closed trades by setup yet. Close a few trades and setup performance will appear here.</div>
                  ) : (
                    Object.entries(setupStats).map(([setup, data]) => (
                      <div key={setup} className="rounded-xl border p-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-medium text-slate-800">{setup}</span>
                          <span className={data.pnl >= 0 ? "text-emerald-600 font-medium" : "text-rose-600 font-medium"}>{fmtCurrency(data.pnl)}</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-slate-600">
                          <span>Trades: {data.trades}</span>
                          <span>Total R: {fmtNumber(data.r)}</span>
                          <span>Avg R: {fmtNumber(data.trades ? data.r / data.trades : 0)}</span>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader><CardTitle>Long vs Short Performance</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {["Long", "Short"].map((side) => {
                    const data = longShortStats[side as Direction];
                    const avgR = data.trades ? data.r / data.trades : 0;
                    return (
                      <div key={side} className="rounded-xl border p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-800">{side}</span>
                          <span className={data.pnl >= 0 ? "text-emerald-600 font-medium" : "text-rose-600 font-medium"}>{fmtCurrency(data.pnl)}</span>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-slate-600">
                          <span>Trades: {data.trades}</span>
                          <span>Total R: {fmtNumber(data.r)}</span>
                          <span>Avg R: {fmtNumber(avgR)}</span>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader><CardTitle>Trading Discipline Score</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <div className="text-3xl font-bold">{disciplineScore}/100</div>
                  <div className="text-sm text-slate-600">Score based on rule breaks and whether trades followed your system.</div>
                  <div className="rounded-xl bg-slate-100 p-3 text-sm text-slate-600">Higher score means you are consistently following your process.</div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl shadow-sm">
                <CardHeader><CardTitle>Best Performing Setup</CardTitle></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {bestSetup ? (
                    <div className="rounded-xl border p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{bestSetup.name}</span>
                        <span className="text-emerald-600 font-medium">Avg {fmtNumber(bestSetup.avgR)}R</span>
                      </div>
                      <div className="mt-2 text-slate-600">Trades: {bestSetup.trades} • Total R: {fmtNumber(bestSetup.totalR)}</div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-slate-100 p-3 text-slate-600">Log and close a few trades to see which setup performs best.</div>
                  )}
                </CardContent>
              </Card>

              
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}


