//! `folio-perf`: validate and analyze Folio pointer-to-paint traces.
//!
//! Exit codes: `0` success, `1` usage or I/O error, `2` gate failure,
//! `3` unusable or synthetic trace.

use std::path::{Path, PathBuf};
use std::process::ExitCode;

use folio_perf::{Analysis, Options, Trace, Verdict, analyze, synthetic};

const USAGE: &str = "\
folio-perf - Folio pointer-to-paint measurements

Usage:
  folio-perf analyze <trace.json> [--json] [--out <report.json>] [--present]
                                    [--max-p95 <ms>] [--max-dropped <percent>]
  folio-perf synth [--out <trace.json>] [--p50 <ms>] [--p95 <ms>] [--dropped <percent>]
  folio-perf --help

analyze reads a trace written by perf/probe.js, validates it, prints p50, p95,
the dropped-frame percentage and the verdict against the constitution's gate.
--present gates the presented value (draw plus one refresh) instead of the draw value.
synth writes a synthetic trace for tests; it is never a measurement.
";

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        Some("analyze") => analyze_command(&args[1..]),
        Some("synth") => synth_command(&args[1..]),
        Some("--help" | "-h" | "help") => {
            println!("{USAGE}");
            ExitCode::SUCCESS
        }
        Some(other) => {
            eprintln!("unknown command: {other}\n");
            eprintln!("{USAGE}");
            ExitCode::from(1)
        }
        None => {
            eprintln!("{USAGE}");
            ExitCode::from(1)
        }
    }
}

struct AnalyzeArgs {
    trace: PathBuf,
    json: bool,
    out: Option<PathBuf>,
    options: Options,
}

fn analyze_command(args: &[String]) -> ExitCode {
    let parsed = match parse_analyze(args) {
        Ok(parsed) => parsed,
        Err(message) => {
            eprintln!("{message}\n");
            eprintln!("{USAGE}");
            return ExitCode::from(1);
        }
    };

    let text = match std::fs::read_to_string(&parsed.trace) {
        Ok(text) => text,
        Err(error) => {
            eprintln!("cannot read {}: {error}", parsed.trace.display());
            return ExitCode::from(1);
        }
    };

    let trace = match Trace::from_json(&text) {
        Ok(trace) => trace,
        Err(error) => {
            eprintln!("{}: {error}", parsed.trace.display());
            return ExitCode::from(3);
        }
    };

    let analysis = match analyze(&trace, &parsed.options) {
        Ok(analysis) => analysis,
        Err(error) => {
            eprintln!("{}: {error}", parsed.trace.display());
            return ExitCode::from(3);
        }
    };

    let (label, code) = match &analysis.verdict {
        Verdict::Pass => ("PASS".to_string(), 0u8),
        Verdict::Fail { reasons } => (format!("FAIL ({})", reasons.join("; ")), 2u8),
        Verdict::NotAMeasurement => ("n/a (synthetic trace, not a measurement)".to_string(), 3u8),
    };

    let report = build_report(&parsed, &trace, &analysis, &label, code);

    if let Some(path) = &parsed.out {
        if let Err(error) = write_json(path, &report) {
            eprintln!("cannot write {}: {error}", path.display());
            return ExitCode::from(1);
        }
    }

    if parsed.json {
        let text = serde_json::to_string_pretty(&report).unwrap_or_default();
        println!("{text}");
    } else {
        print_text(&trace, &analysis);
        println!("gate     : {label}");
        if let Verdict::Fail { reasons } = &analysis.verdict {
            for reason in reasons {
                println!("           - {reason}");
            }
        }
    }

    ExitCode::from(code)
}

fn build_report(
    parsed: &AnalyzeArgs,
    trace: &Trace,
    analysis: &Analysis,
    label: &str,
    code: u8,
) -> serde_json::Value {
    serde_json::json!({
        "trace": parsed.trace.display().to_string(),
        "scenario": &trace.scenario.name,
        "seed": trace.scenario.seed,
        "samples": analysis.samples,
        "host": {
            "os": &trace.host.os,
            "machine": &trace.host.machine,
            "cpu": &trace.host.cpu,
            "shell": &trace.host.shell,
            "app_version": &trace.host.app_version,
            "synthetic": trace.host.synthetic,
        },
        "display": {
            "width": trace.display.width,
            "height": trace.display.height,
            "device_pixel_ratio": trace.display.device_pixel_ratio,
            "refresh_hz": trace.display.refresh_hz,
        },
        "draw": &analysis.draw,
        "presented": &analysis.presented,
        "dropped_percent": analysis.dropped_percent,
        "frames": {
            "painted": trace.frames.painted,
            "expected": trace.frames.expected,
        },
        "gate_on_presented": parsed.options.gate_on_presented,
        "gated_p95_ms": analysis.gated_p95_ms,
        "gate": {
            "max_p95_ms": parsed.options.max_p95_ms,
            "max_dropped_percent": parsed.options.max_dropped_percent,
            "verdict": label,
            "exit_code": code,
        },
    })
}

fn write_json(path: &Path, report: &serde_json::Value) -> std::io::Result<()> {
    let text = serde_json::to_string_pretty(report).unwrap_or_default();
    std::fs::write(path, format!("{text}\n"))
}

fn print_text(trace: &Trace, analysis: &Analysis) {
    println!(
        "trace    : {} (seed {}, {} samples)",
        trace.scenario.name, trace.scenario.seed, analysis.samples
    );
    println!(
        "host     : {} / {} / {} / {} / {}",
        trace.host.os, trace.host.machine, trace.host.cpu, trace.host.shell, trace.host.app_version
    );
    println!(
        "display  : {}x{} @ {:.1} Hz, dpr {:.2}",
        trace.display.width,
        trace.display.height,
        trace.display.refresh_hz,
        trace.display.device_pixel_ratio
    );
    println!(
        "draw     : p50 {:.2} ms, p95 {:.2} ms, max {:.2} ms",
        analysis.draw.p50_ms, analysis.draw.p95_ms, analysis.draw.max_ms
    );
    println!(
        "present  : p50 {:.2} ms, p95 {:.2} ms, max {:.2} ms (one {:.1} Hz frame added)",
        analysis.presented.p50_ms,
        analysis.presented.p95_ms,
        analysis.presented.max_ms,
        trace.display.refresh_hz
    );
    println!(
        "gated    : p95 {:.2} ms ({})",
        analysis.gated_p95_ms,
        if analysis.gated_p95_ms == analysis.presented.p95_ms {
            "presented"
        } else {
            "draw"
        }
    );
    println!(
        "dropped  : {:.2} % ({}/{} frames painted)",
        analysis.dropped_percent, trace.frames.painted, trace.frames.expected
    );
}

fn parse_analyze(args: &[String]) -> Result<AnalyzeArgs, String> {
    let mut trace: Option<PathBuf> = None;
    let mut json = false;
    let mut out = None;
    let mut options = Options::default();
    let mut index = 0;

    while index < args.len() {
        let arg = args[index].as_str();
        match arg {
            "--json" => json = true,
            "--present" => options.gate_on_presented = true,
            "--out" => {
                out = Some(PathBuf::from(next_value(args, index, arg)?));
                index += 1;
            }
            "--max-p95" => {
                options.max_p95_ms = parse_number(next_value(args, index, arg)?, arg)?;
                index += 1;
            }
            "--max-dropped" => {
                options.max_dropped_percent = parse_number(next_value(args, index, arg)?, arg)?;
                index += 1;
            }
            other if other.starts_with("--") => {
                return Err(format!("unknown flag: {other}"));
            }
            other => {
                if trace.is_some() {
                    return Err(format!("unexpected argument: {other}"));
                }
                trace = Some(PathBuf::from(other));
            }
        }
        index += 1;
    }

    Ok(AnalyzeArgs {
        trace: trace.ok_or("analyze needs a trace path")?,
        json,
        out,
        options,
    })
}

struct SynthArgs {
    out: Option<PathBuf>,
    p50: f64,
    p95: f64,
    dropped: f64,
}

fn synth_command(args: &[String]) -> ExitCode {
    let parsed = match parse_synth(args) {
        Ok(parsed) => parsed,
        Err(message) => {
            eprintln!("{message}\n");
            eprintln!("{USAGE}");
            return ExitCode::from(1);
        }
    };

    let trace = synthetic(parsed.p50, parsed.p95, parsed.dropped);
    let text = match serde_json::to_string_pretty(&trace) {
        Ok(text) => format!("{text}\n"),
        Err(error) => {
            eprintln!("cannot serialize the synthetic trace: {error}");
            return ExitCode::from(1);
        }
    };

    match parsed.out {
        Some(path) => {
            if let Err(error) = std::fs::write(&path, text) {
                eprintln!("cannot write {}: {error}", path.display());
                return ExitCode::from(1);
            }
            eprintln!("wrote {} (synthetic, not a measurement)", path.display());
        }
        None => print!("{text}"),
    }

    ExitCode::SUCCESS
}

fn parse_synth(args: &[String]) -> Result<SynthArgs, String> {
    let mut parsed = SynthArgs {
        out: None,
        p50: 6.0,
        p95: 10.0,
        dropped: 0.0,
    };
    let mut index = 0;

    while index < args.len() {
        let arg = args[index].as_str();
        match arg {
            "--out" => {
                parsed.out = Some(PathBuf::from(next_value(args, index, arg)?));
                index += 1;
            }
            "--p50" => {
                parsed.p50 = parse_number(next_value(args, index, arg)?, arg)?;
                index += 1;
            }
            "--p95" => {
                parsed.p95 = parse_number(next_value(args, index, arg)?, arg)?;
                index += 1;
            }
            "--dropped" => {
                parsed.dropped = parse_number(next_value(args, index, arg)?, arg)?;
                index += 1;
            }
            other => return Err(format!("unknown flag: {other}")),
        }
        index += 1;
    }

    Ok(parsed)
}

fn next_value<'a>(args: &'a [String], index: usize, flag: &str) -> Result<&'a str, String> {
    args.get(index + 1)
        .map(String::as_str)
        .ok_or_else(|| format!("{flag} needs a value"))
}

fn parse_number(value: &str, flag: &str) -> Result<f64, String> {
    value
        .parse::<f64>()
        .map_err(|_| format!("{flag} is not a number: {value}"))
}
