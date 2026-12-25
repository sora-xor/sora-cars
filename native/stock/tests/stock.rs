use stock_replay::{MAX_WIRE, binding, execute, outcome, profile, profile_id, race};

#[test]
fn full_profile_and_source_binding() {
    let mut id = profile()[..32].to_vec();
    id[31] |= 1;
    assert_eq!(profile_id().as_slice(), id);
    assert_ne!(binding(&[0]).unwrap(), binding(&[0, 0]).unwrap());
    for n in 0..64 {
        let digest = binding(&[n]).unwrap();
        assert!(
            digest
                .chunks_exact(8)
                .all(|v| u64::from_le_bytes(v.try_into().unwrap()) < 0xffffffff00000001)
        );
    }
}

#[test]
fn boundaries_fail_closed() {
    for size in [0, 3, 4, 5, 51, 52, 53, 54, MAX_WIRE, MAX_WIRE + 1] {
        let mut wire = b"SCR1".to_vec();
        wire.extend(binding(&[]).unwrap());
        wire.resize(size, 0);
        assert!(execute(&[], &wire).is_err());
    }
}

#[test]
fn selection_uses_frozen_state_in_original_slot_order() {
    let mut state = race::initial_state(race::Track::Sakura, 4).unwrap();
    state.tick = race::MAX_TICKS;
    let mut through = state.tick;
    for c in &mut state.cars {
        c.progress = 500;
    }
    assert_eq!(outcome(&state, through).1, [0, 1, 2, 3]);
    for i in [2, 3] {
        state.cars[i].finish_tick = Some(400);
    }
    state.cars[0].finish_tick = Some(405);
    assert_eq!(outcome(&state, through).1, [2, 3]);
    state.cars[3].dnf_tick = Some(420);
    assert_eq!(outcome(&state, through).1, [2]);
    for c in &mut state.cars {
        c.dnf_tick = Some(420);
    }
    assert!(outcome(&state, through).1.is_empty());
    state.tick = 420;
    state.cars[1].dnf_tick = None;
    for t in [420, 426, 8100] {
        through = t;
        assert_eq!(outcome(&state, through).1, [1]);
    }
}

// An SDK-produced vector exercises both certificate implementations even
// when the native verifier is tested without a browser or Node installed.
#[test]
fn public_vector_checks_complete_record_and_post_terminal_suffix() {
    let record = include_bytes!("../../../tests/fixtures/stock-replay/record.bin");
    let envelope = include_bytes!("../../../tests/fixtures/stock-replay/envelope.bin");
    let outcome = include_bytes!("../../../tests/fixtures/stock-replay/outcome.bin");
    let result = stock_replay::verify(record, envelope, outcome).unwrap();
    assert_eq!(
        (result.terminal, result.through, result.winners),
        (18, 30, vec![0])
    );
    let mut source = record.to_vec();
    source[5] ^= 1;
    assert!(stock_replay::verify(&source, envelope, outcome).is_err());
    let payload = envelope.windows(4).position(|w| w == b"SCR1").unwrap();
    let controls = payload + 54;
    let signatures = controls + 2 * 30;
    for pos in [
        0,
        payload,
        payload + 52,
        controls,
        controls + 2 * 18,
        controls + 2 * 24,
        signatures,
        signatures + 3309,
        envelope.len() - 1,
    ] {
        let mut edited = envelope.to_vec();
        edited[pos] ^= 1;
        assert!(
            stock_replay::verify(record, &edited, outcome).is_err(),
            "byte {pos}"
        );
    }
    assert!(stock_replay::verify(record, envelope, &outcome[1..]).is_err());
}
