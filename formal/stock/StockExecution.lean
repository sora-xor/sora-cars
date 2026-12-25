import StockEncoding

/- Executable integer replay over the seven register words. This consumes the
   authenticated six-bit controls, a course table, and a removal schedule. The
   verifier computes each word itself. There is no prover-supplied field witness. -/
namespace StockExecution
open StockRows StockTick

/-- The Stock compiler numbers the courses NeonTokyo, Harbor, Sakura. -/
structure Course where
  id : Fin 3
  bends : Array Int

def lap (c : Course) : Int := if c.id = 0 then 2000000 else if c.id = 1 then 2400000 else 1800000
def goal (c : Course) := 3 * lap c

theorem goalBounds (c : Course) : 0 ≤ goal c ∧ goal c ≤ 7200000 := by
  unfold goal lap
  split <;> first | omega | split <;> omega

def rain (c : Course) (tick : Nat) : Bool :=
  let phase := (tick / 300) % 4
  if c.id = 0 then phase == 2 else if c.id = 1 then phase == 1 || phase == 2 else phase == 3

def wind (c : Course) (tick : Nat) : Int :=
  let strength : Int := if c.id = 0 then 4 else if c.id = 1 then 16 else 8
  #[0,1,2,1,0,-1,-2,-1].getD ((tick / 90) % 8) 0 * strength

def obstacle (c : Course) (p : Int) : StockMotion.Object :=
  let offset := p % lap c
  let cell := offset * 12 / lap c
  let kinds : Array Int :=
    if c.id = 0 then #[0,1,0,2,0,1,2,0,1,0,2,1]
    else if c.id = 1 then #[1,2,0,1,0,2,1,0,2,1,0,2]
    else #[0,0,2,1,0,2,0,1,0,2,0,1]
  let kind := kinds.getD cell.toNat 0
  let x := if kind = 0 then 7400 else if kind = 1 then 5600 else (1800 : Int)
  ⟨offset, (2*cell+1) * lap c / 24, kind, if cell % 2 = 0 then -x else x⟩

def bend (c : Course) (p : Int) := c.bends.getD ((p+100000)/5000).toNat 0

theorem bendInRange (c : Course) (p : Int) (reachable : -12000 ≤ p ∧ p ≤ goal c)
    (size : c.bends.size = if c.id = 0 then 1221 else if c.id = 1 then 1461 else 1101) :
    ((p+100000)/5000).toNat < c.bends.size := by
  have valid : (lap c = 2000000 ∧ (c.bends.size : Int) = 1221) ∨
      (lap c = 2400000 ∧ (c.bends.size : Int) = 1461) ∨
      (lap c = 1800000 ∧ (c.bends.size : Int) = 1101) := by
    unfold lap
    rw [size]
    split <;> simp_all <;> split <;> simp_all
  have := StockMotion.roadIndexInRange p _ _ valid reachable.1 reachable.2
  omega

def controls (mask : Nat) : StockMotion.Controls :=
  ⟨mask.testBit 5, mask.testBit 1, mask.testBit 0,
   mask.testBit 3, mask.testBit 2, mask.testBit 4⟩

def seats (count : Nat) := (List.finRange 8).filter (fun i => decide (i.val < count))
def orderedPairs (count : Nat) : Pairs :=
  (seats count).flatMap fun i =>
    ((seats count).filter (fun j => decide (i < j))).map fun j => (i,j)

/-- The fixed eight-slot representation freezes seats outside the admitted grid. -/
def publicInputs (c : Course) (count tick : Nat) (masks : Array Nat)
    (removed : Slot → Bool) (s : State) : Inputs :=
  ⟨rain c tick, wind c tick, fun i => bend c (s i).p, fun i => obstacle c (s i).p,
   fun i => controls (masks.getD i.val 0), fun i => decide (count ≤ i.val) || removed i⟩

/-- Materialize intermediate values once per tick and pair. -/
def lookup {α : Type} (a : Vector α 8) : Slot → α := fun i => a[i.val]

theorem lookupEq {α : Type} (f : Slot → α) : lookup (Vector.ofFn f) = f := by
  funext i
  simp [lookup]

def freeze (a : AirPairs) : AirPairs := ⟨lookup (Vector.ofFn a.x),lookup (Vector.ofFn a.count)⟩
theorem freezeEq (a : AirPairs) : freeze a = a := by simp [freeze,lookupEq]

/-- The executable checker uses a contact count per slot. The native replay
    reduces speed after each pair. The proof below equates these conventions. -/
def next (s : State) (u : Inputs) (pairs : Pairs) (tick : Nat) (line : Int) : Words :=
  let moved := lookup (Vector.ofFn (airMove s u))
  let active := lookup (Vector.ofFn (live s u))
  let contacts := pairs.foldl (fun v ij =>
    freeze (pairAir (fun i => (moved i).p) active ij.1 ij.2 v))
    (⟨fun i => (moved i).x, fun _ => 0⟩ : AirPairs)
  fun i =>
    let car := moved i
    airEnd true (u.removed i) tick line (pack (s i))
      (withContact car (contacts.x i) (max 0 (car.s - 120 * contacts.count i)))

theorem nextMatches (s : State) (u : Inputs) (pairs : Pairs) (tick : Nat) (line : Int) :
    next s u pairs tick line = airTick s u pairs tick line := by
  funext i
  simp only [next,lookupEq,freezeEq,airTick,airContacts]

/-- Decode seven consecutive signed register values without reducing modulo a field. -/
def readCar (v : Fin 7 → Int) : Option Reg :=
  if (v 5 = 0 ∨ v 5 = 1) ∧ 0 ≤ v 6 then
    some ⟨v 0,v 1,v 2,v 3,v 4,v 5 == 1,(v 6).toNat⟩
  else none

theorem readCarExact (v : Fin 7 → Int) (r : Reg) :
    readCar v = some r ↔ v = StockEncoding.words r := by
  constructor
  · unfold readCar
    split
    · rename_i h
      intro eq
      cases eq
      funext j
      have cases : j = 0 ∨ j = 1 ∨ j = 2 ∨ j = 3 ∨ j = 4 ∨ j = 5 ∨ j = 6 := by omega
      rcases cases with rfl|rfl|rfl|rfl|rfl|rfl|rfl
      · rfl
      · rfl
      · rfl
      · rfl
      · rfl
      · rcases h.1 with zero|one
        · simp [StockEncoding.words,zero]
        · simp [StockEncoding.words,one]
      · simpa [StockEncoding.words] using (Int.toNat_of_nonneg h.2).symm
    · simp
  · rintro rfl
    cases r with
    | mk p x s v e done stamp => cases done <;> simp [StockEncoding.words,readCar]
def read (words : Words) : State := lookup (Vector.ofFn (fun i => unpack (words i)))

theorem readPacked (s : State) : read (packed s) = s := by
  funext i
  simp [read,lookupEq,packed,roundTrip]

def same (a b : Words) : Bool := (List.finRange 8).all (fun i => decide (a i = b i))

theorem sameIff (a b : Words) : same a b = true ↔ a = b := by
  simp [same,List.all_eq_true,funext_iff]

abbrev Schedule := Nat → State → Inputs

/-- This is the actual one-row test used on Rust register dumps. -/
def advance (u : Schedule) (pairs : Pairs) (line : Int) (i : Nat) (old : Words) : Words :=
  let s := read old
  next s (u i s) pairs i line

def rowOK (u : Schedule) (pairs : Pairs) (line : Int) (i : Nat)
    (old claimed : Words) : Bool :=
  same claimed (advance u pairs line i old)

theorem stepExact (u : Schedule) (pairs : Pairs) (line : Int) (hl : 0 ≤ line) (i : Nat) :
    advance u pairs line i (packed (runState u pairs line i)) =
      packed (runState u pairs line (i+1)) := by
  rw [advance,readPacked,nextMatches]
  funext k
  exact fullTickMatches _ _ _ _ _ (reachableValid u pairs line hl i) k

/-- Reachability follows from the Boolean grid and row checks for integer replay.
    In particular the realization hypothesis of StockTick.wholeTrace is discharged
    for this checker. No assumption about the meaning of an intermediate wire. -/
theorem exactReplay (u : Schedule) (pairs : Pairs) (line : Int) (hl : 0 ≤ line)
    (ticks : Nat) (raw : Nat → Words)
    (origin : same (raw 0) (packed grid))
    (checked : ∀ i, i < ticks → rowOK u pairs line i (raw i) (raw (i+1))) :
    ∀ i, i ≤ ticks → raw i = packed (runState u pairs line i) := by
  intro i
  induction i with
  | zero => exact fun _ => (sameIff ..).mp origin
  | succ i ih =>
    intro hi
    have h := (sameIff ..).mp (checked i hi)
    rw [ih (by omega),stepExact u pairs line hl] at h
    exact h

/-- Any selected checkpoint must have exactly the register values of the integer model. -/
theorem checkpointExact (u : Schedule) (pairs : Pairs) (line : Int) (hl : 0 ≤ line)
    (ticks : Nat) (raw : Nat → Words) (k : Nat) (hk : k ≤ ticks) (checkpoint : State)
    (origin : same (raw 0) (packed grid))
    (checked : ∀ i, i < ticks → rowOK u pairs line i (raw i) (raw (i+1)))
    (pin : same (raw k) (packed checkpoint)) :
    checkpoint = runState u pairs line k := by
  have h := ((sameIff ..).mp pin).symm.trans (exactReplay u pairs line hl ticks raw origin checked k hk)
  simpa only [readPacked] using congrArg read h

end StockExecution
