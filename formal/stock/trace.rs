//! Local conformance probe for the integer physics projection.
//! Print the native register order before every tick and at T.
use std::io::{self, Read, Write};

use stock_replay::race;

fn main() {
    let mut data = String::new();
    io::stdin().read_to_string(&mut data).unwrap();
    let mut numbers = data
        .split_ascii_whitespace()
        .map(|s| s.parse::<i64>().unwrap());
    let mut output = io::BufWriter::new(io::stdout().lock());
    while let Some(id) = numbers.next() {
        let track = match id {
            0 => race::Track::NeonTokyo,
            1 => race::Track::Harbor,
            2 => race::Track::Sakura,
            _ => panic!("unknown track"),
        };
        let count = usize::try_from(numbers.next().unwrap()).unwrap();
        let ticks = u32::try_from(numbers.next().unwrap()).unwrap();
        let removed: Vec<_> = numbers.by_ref().take(count).collect();
        let mut state = race::initial_state(track, count).unwrap();
        for value in track.road() {
            write!(output, "{value} ").unwrap();
        }
        writeln!(output).unwrap();
        for tick in 0..=ticks {
            for (slot, car) in state.cars.iter().enumerate() {
                let dnf = removed[slot];
                assert_eq!(
                    car.dnf_tick.map(i64::from),
                    (0 <= dnf && dnf < i64::from(tick)).then_some(dnf)
                );
            }
            let removals: Vec<u8> = removed
                .iter()
                .enumerate()
                .filter_map(|(slot, &t)| {
                    (t == i64::from(tick)).then_some(u8::try_from(slot).unwrap())
                })
                .collect();
            if !removals.is_empty() {
                race::apply_dnf(&mut state, &removals).unwrap();
            }
            assert_eq!(race::is_terminal(&state), tick == ticks);
            for (slot, car) in state.cars.iter().enumerate() {
                let dnf = removed[slot];
                assert_eq!(
                    car.dnf_tick.map(i64::from),
                    (0 <= dnf && dnf <= i64::from(tick)).then_some(dnf)
                );
            }
            for value in race::registers(&state) {
                write!(output, "{value} ").unwrap();
            }
            writeln!(output).unwrap();
            if tick < ticks {
                let frame: Vec<_> = numbers
                    .by_ref()
                    .take(count)
                    .map(|n| u16::try_from(n).unwrap())
                    .collect();
                race::step(&mut state, &frame).unwrap();
            }
        }
        let through = removed
            .iter()
            .filter_map(|&t| u32::try_from(t).ok())
            .fold(ticks, u32::max);
        for slot in stock_replay::outcome(&state, through).1 {
            write!(output, "{slot} ").unwrap();
        }
        writeln!(output).unwrap();
    }
    output.flush().unwrap();
}
