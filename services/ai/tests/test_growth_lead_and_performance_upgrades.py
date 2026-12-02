"""Unit checks for Growth Lead 30-day plan horizon, Performance experiment_design, and facts.py month guard."""
from conftest import run_job
from examples.six_role_requests import (
    growth_lead_request,
    metrics,
    mock_research_request,
    request,
)
from src.guardrails.facts import _digit_runs, unsupported_numbers


def test_facts_modal_may_does_not_inject_digit_five():
    assert "5" not in _digit_runs("You may enjoy quiet river districts.")
    assert unsupported_numbers("You may enjoy quiet river districts.", ["Quiet river districts suit families."]) == []
    assert "5" in _digit_runs("Available in May 2026.")


def test_growth_lead_plan_carries_thirty_day_roadmap(client):
    base = mock_research_request()
    research = run_job(client, base)["result"]
    plan_res = run_job(client, growth_lead_request(base, research))
    assert plan_res["status"] == "completed", plan_res
    plan = plan_res["result"]["result"]
    assert plan["plan_horizon_days"] == 30
    assert plan["plan_version"] == 1
    assert len(plan["thirty_day_roadmap"]) == 4


def test_performance_experiment_hypothesis_includes_structured_design(client):
    base = mock_research_request()
    metrics_payload = metrics(base)
    exp_job = request(
        base,
        "experiment.hypothesis",
        {
            "metrics": metrics_payload,
            "experiment": {
                "hypothesis": "Adding localized CTA improves click-through rate",
                "control_variant": "generic_cta",
                "treatment_variant": "localized_cta",
                "primary_metric": "clicks",
                "period": {"start": "2026-10-01T00:00:00Z", "end": "2026-10-15T00:00:00Z"},
                "grouping": "campaign_variant",
            },
        },
    )
    out = run_job(client, exp_job)
    assert out["status"] == "completed", out
    rep = out["result"]["result"]
    assert rep["experiment_design"] is not None
    assert rep["experiment_design"]["causal_claim_allowed"] is False
    assert rep["experiment_design"]["primary_metric"] == "clicks"
