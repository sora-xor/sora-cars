; Exact word arithmetic used by the Goldilocks fixed-twiddle butterfly.
; Run: z3 montgomery.smt2
; Each push/check/pop asks independently for a counterexample. Expect six unsat results.
(set-logic QF_BV)
(define-sort Word () (_ BitVec 64))
(define-sort DoubleWord () (_ BitVec 128))
(define-sort Wide () (_ BitVec 65))
(define-fun p () Word #xffffffff00000001)
(define-fun epsilon () Word #x00000000ffffffff)
(define-fun w65 ((x Word)) Wide ((_ zero_extend 1) x))
(define-fun w128 ((x Word)) DoubleWord ((_ zero_extend 64) x))
(define-fun lo64 ((x DoubleWord)) Word ((_ extract 63 0) x))
(define-fun hi64 ((x DoubleWord)) Word ((_ extract 127 64) x))
(define-fun bitword ((flag Bool)) Word (ite flag #x0000000000000001 #x0000000000000000))

; For every 64-bit product low word:
(declare-const lo Word)
(define-fun shifted () Word (bvshl lo (_ bv32 64)))
(define-fun m () Word (bvadd lo shifted))
(define-fun carry () Bool (bvult m lo))
(define-fun h () Word (bvlshr m (_ bv32 64)))
(define-fun mpHi () Word (bvsub (bvsub m h) (bitword carry)))
; Full m*p = m*2^64 − m*2^32 + m. The mathematical result fits in 128 bits.
(define-fun mp () DoubleWord
  (bvadd (bvsub (bvshl (w128 m) (_ bv64 128))
                (bvshl (w128 m) (_ bv32 128)))
         (w128 m)))

(echo "1. Low word of m*p cancels the product low word")
(push 1)
(assert (distinct (lo64 mp) lo))
(check-sat)
(pop 1)

(echo "2. Computed mpHi equals the full product high word")
(push 1)
(assert (distinct mpHi (hi64 mp)))
(check-sat)
(pop 1)

(echo "3. Both unsigned subtractions forming mpHi fit, and mpHi is canonical")
(push 1)
(assert (or (bvult m h)
            (bvult (bvsub m h) (bitword carry))
            (bvuge mpHi p)))
(check-sat)
(pop 1)

; For any canonical a,b, not only for the values reached by the butterfly:
(declare-const a Word)
(declare-const b Word)
(define-fun canonicalInputs () Bool (and (bvult a p) (bvult b p)))
(define-fun biased () Word (bvadd a epsilon))
(define-fun sum () Word (bvadd biased b))
(define-fun addCarry () Bool (bvult sum biased))
(define-fun plus () Word (ite addCarry sum (bvsub sum epsilon)))
(define-fun exactSum () Wide (bvadd (w65 a) (w65 b)))
(define-fun expectedPlus () Wide
  (ite (bvuge exactSum (w65 p)) (bvsub exactSum (w65 p)) exactSum))

(echo "4. Bias fits and the machine carry is precisely the need to subtract p")
(push 1)
(assert canonicalInputs)
(assert (or (bvult biased a)
            (distinct addCarry (bvuge exactSum (w65 p)))))
(check-sat)
(pop 1)

(echo "5. Corrected sum is canonical and equals the 65-bit modular sum")
(push 1)
(assert canonicalInputs)
(assert (or (bvuge plus p) (distinct (w65 plus) expectedPlus)))
(check-sat)
(pop 1)

(define-fun minus () Word
  (let ((diff (bvsub a b))) (ite (bvult a b) (bvsub diff epsilon) diff)))
(define-fun expectedMinus () Wide
  (ite (bvult a b) (bvsub (bvadd (w65 a) (w65 p)) (w65 b))
                   (bvsub (w65 a) (w65 b))))

(echo "6. Corrected difference is canonical and equals the 65-bit modular difference")
(push 1)
(assert canonicalInputs)
(assert (or (bvuge minus p) (distinct (w65 minus) expectedMinus)))
(check-sat)
(pop 1)
(exit)
