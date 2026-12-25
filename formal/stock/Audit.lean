import StockAwards
import StockFinality
import Lean.Elab.Command
import Lean.Util.CollectAxioms

/- Check transitive axioms using Lean's environment, including the archived
   modules. A new trust assumption must not silently enter the replay proof. -/
open Lean

run_cmd do
  let modules := #[`StockRows, `StockMotion, `StockTick, `StockEncoding, `StockWinners,
                   `PayoutArithmetic, `StockExecution, `StockCutoff, `StockAwards, `StockFinality]
  let allowed := #[`propext, `Classical.choice, `Quot.sound]
  let header := (← getEnv).header
  for name in modules do
    let some i := header.moduleNames.idxOf? name | throwError "Module {name} missing"
    let mut count := 0
    for decl in header.moduleData[i]!.constants do
      if decl.isTheorem then
        count := count + 1
        for dep in ← collectAxioms decl.name do
          unless allowed.contains dep do
            throwError "Unexpected axiom {dep} in {decl.name}"
    if count == 0 then throwError "No checked theorems in {name}"
