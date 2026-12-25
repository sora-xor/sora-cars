import StockAwards

/- Local differential interpreter. The input stream comes from check.py after
   checking the original fixture snapshots against the Rust simulator. -/
open StockRows StockTick StockExecution StockCutoff

private def numbers (stream : IO.FS.Stream) : IO (Array Int) := do
  let line ← stream.getLine
  let fields := line.trimAscii.toString.splitOn " "
  fields.toArray.mapM fun s =>
    match s.toInt? with
    | some n => pure n
    | none => throw (IO.userError s!"invalid integer {s}")

private def readRow (stream : IO.FS.Stream) (count : Nat) : IO Words := do
  let vals ← numbers stream
  unless vals.size == 7 * count do throw (IO.userError "wrong register count")
  let mut records := #[]
  for i in [:count] do
    let some r := readCar (fun j => vals[i * 7 + j.val]!) |
      throw (IO.userError "invalid finish registers")
    records := records.push r
  return lookup (Vector.ofFn (fun i => records.getD i.val (pack (grid i))))

private def checkRace (stream : IO.FS.Stream) (index : Nat) : IO Nat := do
  let header ← numbers stream
  unless header.size ≥ 3 && header.all (· ≥ 0) do throw (IO.userError "bad race header")
  let id := header[0]!.toNat
  let count := header[1]!.toNat
  let ticks := header[2]!.toNat
  unless 2 ≤ count && count ≤ 8 && ticks ≤ 8100 do throw (IO.userError "bad replay dimensions")
  let winners := (header.extract 3 header.size).toList.map Int.toNat
  if hi : id < 3 then
    let c : Course := ⟨⟨id,hi⟩, ← numbers stream⟩
    let removals ← numbers stream
    unless removals.size == count && removals.all (fun t => -1 ≤ t && t < 2^32) do
      throw (IO.userError "bad removal schedule")
    let mut frames := #[]
    for _ in [:ticks] do
      let frame ← numbers stream
      unless frame.size == count && frame.all (fun m => 0 ≤ m && m < 64) do
        throw (IO.userError "bad controls")
      frames := frames.push (frame.map Int.toNat)
    let history : History := ⟨count,fun i => frames.getD i #[],fun s =>
      let t := removals.getD s.val (-1)
      if t < 0 then none else some ⟨t.toNat % (2^32), Nat.mod_lt _ (by decide)⟩⟩
    let pairs := orderedPairs count
    let mut row ← readRow stream count
    unless same row (packed grid) do throw (IO.userError s!"race {index} grid")
    for t in [:ticks] do
      if terminal history t row then throw (IO.userError s!"race {index} early terminal at {t}")
      let after ← readRow stream count
      unless rowOK (inputs c history) pairs (goal c) t row after do
        throw (IO.userError s!"race {index} differs on step {t}")
      row := after
    unless terminal history ticks row do throw (IO.userError s!"race {index} incomplete")
    let some wins := selected history ticks row | throw (IO.userError s!"race {index} no decision")
    unless StockWinners.winnerSlots wins == winners do
      throw (IO.userError s!"race {index} winner slots changed")
    return ticks
  else throw (IO.userError "unknown course")

private def checkDistribution (stream : IO.FS.Stream) (index : Nat) : IO Unit := do
  let values ← numbers stream
  unless values.size ≥ 3 && values.all (· ≥ 0) do throw (IO.userError "bad payout row")
  let data := values.map Int.toNat
  let n := data[0]!
  let stake := data[1]!
  let pool := data[2]!
  let amounts := data.extract 3 (3+n)
  let owners := (data.extract (3+n) (3+2*n)).toList
  let wins := (data.extract (3+2*n) data.size).toList
  unless amounts.size == n && wins.all (· < n) do throw (IO.userError "bad payout dimensions")
  let slots := List.range n
  let recipients := if wins.isEmpty then slots else wins
  let paid := recipients.map fun i => amounts[i]!
  unless pool == n*stake && amounts.toList.sum == pool && paid == orderedShares n stake wins &&
      owners == slots.map (itemRecipient wins) do
    throw (IO.userError s!"payout {index} differs")

def main : IO Unit := do
  let stdin ← IO.getStdin
  let n := (← numbers stdin)[0]!.toNat
  let mut ticks := 0
  for i in [:n] do
    ticks := ticks + (← checkRace stdin i)
  let payouts := (← numbers stdin)[0]!.toNat
  for i in [:payouts] do
    checkDistribution stdin i
  unless (← stdin.getLine).isEmpty do throw (IO.userError "trailing input")
  IO.println s!"Checked {n} races, {ticks} native transitions and {payouts} payout distributions."
