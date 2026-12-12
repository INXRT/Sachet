export type DomainType = "aviation" | "railway";

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type RecommendedAction =
  | "HOLD_AOG"
  | "SPEED_LIMIT"
  | "BAY_INSPECTION"
  | "MONITOR"
  | "CLEAR";

export type GateStatus = "PENDING_SIGNOFF" | "HOLD_APPROVED" | "OVERRIDDEN";

export interface SystemHealth {
  status: string;
  service: string;
  llm_backend: string;
  sandbox_backend: string;
  database_mode: string;
  ephemeral_db_warning: boolean;
  nominal_margin_pct: number;
  degraded_margin_pct: number;
}

export interface PresetScenario {
  id: string;
  title: string;
  filename: string;
  vehicle_code: string;
  domain: DomainType;
  description: string;
}

export interface AlertBanner {
  code: string;
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
}

export interface PhysicsCheckResult {
  check_id: string;
  formula: string;
  source: string;
  inputs: Record<string, number | string>;
  outputs: Record<string, number | string>;
  breached: boolean;
}

export interface PhysicsProof {
  sandbox_backend: string;
  passed: boolean;
  safety_margin_pct: number;
  breached_checks: string[];
  checks: PhysicsCheckResult[];
  stdout_trace: string;
  execution_ms: number;
}

export interface DriftAlert {
  metric: string;
  unit: string;
  baseline_mean: number;
  slope_per_day: number;
  window_days: number;
  "30d_projected_delta": number;
}

export interface MaintenanceTicket {
  id?: string;
  ticket_code: string;
  component: string;
  status?: string;
  severity?: string;
  crew_note: string;
  technician_id: string;
  signed_off_at?: string | null;
  created_at?: string;
}

export interface DriftEvidence {
  drift_narrative: string;
  evaluator_model: string;
  card_model: string;
  drift_alerts: DriftAlert[];
  open_tickets: MaintenanceTicket[];
  serviced_quirk_matches: MaintenanceTicket[];
  matched_serviced_quirk: boolean;
  baselines: Record<
    string,
    {
      unit: string;
      baseline_mean: number;
      baseline_std: number;
      redline_limit: number;
      drift_slope_per_day: number;
      window_days: number;
    }
  >;
  history_timeline: Array<Record<string, number | string>>;
  crew_notes: string[];
  weather_context: Record<string, unknown>;
  crew_context: Record<string, unknown>;
  chart_points: Array<Record<string, number | string>>;
}

export interface GpsBackupSummary {
  gps_samples: number;
  gps_speed_peak_kmh: number;
  gps_speed_mean_kmh: number;
  gps_altitude_min_m: number | null;
  gps_altitude_max_m: number | null;
  offline_row_count: number;
}

export interface OperatorCard {
  id: string;
  run_id: string;
  vehicle_id: string;
  vehicle_code: string;
  domain: DomainType;
  risk_level: RiskLevel;
  recommended_action: RecommendedAction;
  risk_summary: string;
  anomalies_json: Array<Record<string, unknown>>;
  drift_evidence_json: DriftEvidence;
  physics_proof_json: PhysicsProof;
  gps_fallback_active: boolean;
  gps_backup_json: GpsBackupSummary;
  safety_margin_pct: number;
  confidence_score: number;
  sensor_health_status: string;
  requires_mandatory_inspection: boolean;
  alert_banners_json: AlertBanner[];
  gate_status: GateStatus;
  created_at: string;
  updated_at: string;
}

export interface PipelineRun {
  id: string;
  vehicle_code: string;
  domain: DomainType;
  trigger_type: string;
  source_filename: string;
  status: string;
  current_stage: string;
  total_rows: number;
  clean_rows: number;
  quarantined_rows: number;
  noise_filtered_pct: number;
  degraded_flags_json: string[];
  stage_timings_json: Record<string, number>;
  stage_snapshots_json: Record<string, Record<string, unknown>>;
  error_message: string | null;
  started_at: string;
  completed_at: string | null;
  duration_ms: number;
}

export interface AuditLogEntry {
  id: string;
  card_id: string;
  run_id: string;
  vehicle_code: string;
  decision: "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION";
  user_id: string;
  rationale: string;
  downstream_action_json: {
    dispatched?: boolean;
    action_type?: string;
    directive?: string;
    erp_work_order_id?: string;
    webhook_status?: string;
    authorized_by?: string;
    authorized_at?: string;
  };
  created_at: string;
}

export interface VehicleSummary {
  id: string;
  vehicle_code: string;
  domain: DomainType;
  model_type: string;
  route_corridor: string;
  sensor_health: string;
  open_tickets_count: number;
  baselines: Array<{
    metric_name: string;
    unit: string;
    baseline_mean: number;
    redline_limit: number;
    drift_slope_per_day: number;
  }>;
}

export interface VehicleMemoryDossier {
  vehicle: {
    id: string;
    vehicle_code: string;
    domain: DomainType;
    model_type: string;
    route_corridor: string;
    sensor_health: string;
  };
  baselines: Array<{
    metric_name: string;
    unit: string;
    baseline_mean: number;
    baseline_std: number;
    redline_limit: number;
    drift_slope_per_day: number;
    window_days: number;
    updated_at: string;
  }>;
  telemetry_windows: Array<{
    id: string;
    run_id: string | null;
    recorded_at: string;
    source_file: string;
    anomaly_count: number;
    noise_reduction_pct: number;
    confidence_score: number;
    summary_json: Record<string, number>;
  }>;
  maintenance_tickets: MaintenanceTicket[];
  cached_apis: Array<{
    provider: string;
    payload_json: Record<string, unknown>;
    fetched_at: string;
  }>;
}
