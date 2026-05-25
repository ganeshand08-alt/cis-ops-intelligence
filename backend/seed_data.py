"""
seed_data.py — Idempotent seed script for CIS Ops Intelligence.
Run from backend/ directory: python seed_data.py
"""

import os
import sys

# Ensure backend/ is on path
sys.path.insert(0, os.path.dirname(__file__))

from database import SessionLocal, create_tables
from models import (
    ActivityCategory, Activity,
    CloudResourceType,
    AutomationType,
    TicketType,
    EstimationCoefficient,
)
from models.band_rates import BandRate


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def get_or_create(session, model, defaults=None, **kwargs):
    """Fetch an existing row matching kwargs, or create it with merged defaults."""
    instance = session.query(model).filter_by(**kwargs).first()
    if instance is None:
        params = {**kwargs, **(defaults or {})}
        instance = model(**params)
        session.add(instance)
        session.flush()
        return instance, True
    return instance, False


# ---------------------------------------------------------------------------
# 1. Activity Categories
# ---------------------------------------------------------------------------

CATEGORIES = [
    "Compute (VM / EC2)",
    "Container (ECS / K8s)",
    "Storage & File Systems",
    "Networking",
    "Database Management",
    "IAM & Security",
    "Patching & Compliance",
    "Monitoring & Alerting",
    "Cost Management",
    "Backup & Recovery",
    "Incident Management",
    "Change Management",
    "Automation & IaC",
    "Reporting & Documentation",
    "Service Desk & ITSM",
    "Project & Transition",
]


# ---------------------------------------------------------------------------
# 2. Activities  (80 total across 16 categories — 5 per category)
# ---------------------------------------------------------------------------
# Format: (category_name, activity_name, complexity, estimated_hrs)

ACTIVITIES = [
    # Compute (VM / EC2)
    ("Compute (VM / EC2)", "VM / EC2 lifecycle management (provision, resize, decommission)", "L2", 20.0),
    ("Compute (VM / EC2)", "Instance metadata and tagging governance", "L2", 12.0),
    ("Compute (VM / EC2)", "Jump host / bastion host management", "L2", 8.0),
    ("Compute (VM / EC2)", "AMI / VM image management and golden image builds", "L3", 30.0),
    ("Compute (VM / EC2)", "IaC provisioning via CloudFormation / Terraform", "SME", 60.0),

    # Container (ECS / K8s)
    ("Container (ECS / K8s)", "ECS service deployment and task definition updates", "L2", 20.0),
    ("Container (ECS / K8s)", "Container image builds and ECR / registry management", "L2", 16.0),
    ("Container (ECS / K8s)", "ECS cluster scaling and capacity management", "L3", 35.0),
    ("Container (ECS / K8s)", "Kubernetes cluster administration and upgrades", "SME", 60.0),
    ("Container (ECS / K8s)", "Container security scanning and remediation", "L3", 30.0),

    # Storage & File Systems
    ("Storage & File Systems", "S3 / Blob storage lifecycle policy management", "L2", 16.0),
    ("Storage & File Systems", "FSx / Azure Files configuration and monitoring", "L2", 20.0),
    ("Storage & File Systems", "SFTP / Transfer Family user and key management", "L2", 12.0),
    ("Storage & File Systems", "EBS / managed disk snapshot and retention", "L1", 8.0),
    ("Storage & File Systems", "Storage capacity planning and quota management", "L3", 30.0),

    # Networking
    ("Networking", "VPC / VNet configuration and subnet management", "L3", 35.0),
    ("Networking", "Security group and network ACL rule management", "L2", 20.0),
    ("Networking", "Load balancer and DNS record management", "L2", 18.0),
    ("Networking", "VPN and Direct Connect / ExpressRoute management", "SME", 50.0),
    ("Networking", "Network traffic monitoring and troubleshooting", "L2", 16.0),

    # Database Management
    ("Database Management", "RDS / SQL Server instance provisioning and tuning", "L3", 40.0),
    ("Database Management", "Database backup verification and restore testing", "L2", 20.0),
    ("Database Management", "Database user and access rights management", "L2", 12.0),
    ("Database Management", "Query performance monitoring and index optimisation", "SME", 55.0),
    ("Database Management", "Database patching and engine version upgrades", "L3", 35.0),

    # IAM & Security
    ("IAM & Security", "IAM role and policy lifecycle management", "L3", 35.0),
    ("IAM & Security", "MFA enforcement and access key rotation", "L2", 16.0),
    ("IAM & Security", "Service Control Policy / Azure Policy management", "SME", 50.0),
    ("IAM & Security", "Security Hub / Defender findings triage and remediation", "L2", 20.0),
    ("IAM & Security", "Privileged access review and access certifications", "L3", 30.0),

    # Patching & Compliance
    ("Patching & Compliance", "OS patching coordination and execution (Windows)", "L2", 20.0),
    ("Patching & Compliance", "OS patching coordination and execution (Linux)", "L2", 20.0),
    ("Patching & Compliance", "Patch compliance reporting and exception management", "L2", 16.0),
    ("Patching & Compliance", "CIS / NIST benchmark assessment and remediation", "SME", 55.0),
    ("Patching & Compliance", "Vulnerability scan review and ticket closure", "L2", 18.0),

    # Monitoring & Alerting
    ("Monitoring & Alerting", "CloudWatch / Azure Monitor alert configuration", "L2", 18.0),
    ("Monitoring & Alerting", "Dashboard creation and maintenance", "L2", 14.0),
    ("Monitoring & Alerting", "Log aggregation and log group lifecycle management", "L2", 16.0),
    ("Monitoring & Alerting", "On-call alert triage and escalation", "L1", 8.0),
    ("Monitoring & Alerting", "Synthetic monitoring and health-check management", "L3", 30.0),

    # Cost Management
    ("Cost Management", "Monthly cloud cost reporting and variance analysis", "L2", 20.0),
    ("Cost Management", "Rightsizing recommendation review and implementation", "L3", 35.0),
    ("Cost Management", "Reserved Instance / Savings Plan management", "SME", 45.0),
    ("Cost Management", "Tag compliance for cost allocation", "L2", 12.0),
    ("Cost Management", "Budget alert configuration and breach response", "L2", 10.0),

    # Backup & Recovery
    ("Backup & Recovery", "Backup policy configuration and monitoring", "L2", 16.0),
    ("Backup & Recovery", "Backup failure alert triage and remediation", "L1", 8.0),
    ("Backup & Recovery", "Periodic restore testing and DR drill coordination", "L3", 40.0),
    ("Backup & Recovery", "Cross-region / cross-account backup replication", "L3", 30.0),
    ("Backup & Recovery", "Retention policy audit and compliance reporting", "L2", 14.0),

    # Incident Management
    ("Incident Management", "L1 incident triage and initial resolution", "L1", 8.0),
    ("Incident Management", "L2 incident investigation and escalation management", "L2", 20.0),
    ("Incident Management", "Major incident (P1/P2) coordination and bridge management", "L3", 40.0),
    ("Incident Management", "Post-incident review and RCA documentation", "L3", 30.0),
    ("Incident Management", "Incident trend analysis and repeat-incident reduction", "SME", 50.0),

    # Change Management
    ("Change Management", "Standard change request processing and scheduling", "L2", 16.0),
    ("Change Management", "Emergency change coordination and CAB engagement", "L3", 35.0),
    ("Change Management", "Change calendar maintenance and conflict resolution", "L2", 12.0),
    ("Change Management", "Change success rate reporting", "L2", 10.0),
    ("Change Management", "Change process improvement and documentation", "SME", 45.0),

    # Automation & IaC
    ("Automation & IaC", "Terraform module development and state management", "SME", 60.0),
    ("Automation & IaC", "CI/CD pipeline build and maintenance (GitHub Actions / Jenkins)", "SME", 55.0),
    ("Automation & IaC", "Runbook automation with AWS SSM / Azure Automation", "L3", 35.0),
    ("Automation & IaC", "Lambda / Azure Function development for ops tasks", "L3", 40.0),
    ("Automation & IaC", "IaC drift detection and remediation", "L3", 30.0),

    # Reporting & Documentation
    ("Reporting & Documentation", "Monthly ops health report preparation", "L2", 16.0),
    ("Reporting & Documentation", "Runbook and SOP authoring and review", "L2", 14.0),
    ("Reporting & Documentation", "Architecture diagram maintenance", "L2", 10.0),
    ("Reporting & Documentation", "Stakeholder slide deck and exec summary preparation", "L3", 30.0),
    ("Reporting & Documentation", "Knowledge base / Confluence updates", "L1", 8.0),

    # Service Desk & ITSM
    ("Service Desk & ITSM", "Service request fulfilment (standard)", "L1", 8.0),
    ("Service Desk & ITSM", "ServiceNow / ITSM tool administration", "L2", 16.0),
    ("Service Desk & ITSM", "SLA reporting and breach prevention tracking", "L2", 14.0),
    ("Service Desk & ITSM", "CMDB asset record accuracy maintenance", "L2", 12.0),
    ("Service Desk & ITSM", "Complex service request fulfilment (non-standard)", "L3", 35.0),

    # Project & Transition
    ("Project & Transition", "Cloud migration project coordination", "SME", 60.0),
    ("Project & Transition", "Onboarding of new account or workload", "L3", 40.0),
    ("Project & Transition", "Transition knowledge transfer and hypercare management", "L3", 35.0),
    ("Project & Transition", "Project status reporting and stakeholder updates", "L2", 16.0),
    ("Project & Transition", "Risk and dependency tracking for cloud programmes", "L2", 14.0),
]


# ---------------------------------------------------------------------------
# 3. Cloud Resource Types
# ---------------------------------------------------------------------------

CLOUD_RESOURCE_TYPES = [
    # AWS
    ("EC2 Instances", "AWS", 10),
    ("RDS Databases", "AWS", 20),
    ("FSx File Systems", "AWS", 30),
    ("SFTP / Transfer Family", "AWS", 40),
    ("ECS Containers", "AWS", 50),
    # Azure
    ("Virtual Machines", "Azure", 10),
    ("SQL Server Instances", "Azure", 20),
    ("Azure Databases (PaaS)", "Azure", 30),
    ("Azure SFTP", "Azure", 40),
    ("VMSS (Virtual Machine Scale Sets)", "Azure", 50),
]


# ---------------------------------------------------------------------------
# 4. Automation Types
# ---------------------------------------------------------------------------

AUTOMATION_TYPES = [
    ("AI", "#7C3AED", "🤖"),
    ("Infracode", "#0891B2", "🔧"),
    ("ClientMade", "#059669", "🏢"),
]


# ---------------------------------------------------------------------------
# 5. Ticket Types
# ---------------------------------------------------------------------------

TICKET_TYPES = [
    # (name, category, sort_order, effort_hrs)
    ("Incident — L1 (break-fix, user-raised)",         "Incident",        10,  0.5),
    ("Incident — L2 (escalated, needs investigation)",  "Incident",        20,  1.5),
    ("Incident — L3 (critical / major incident)",       "Incident",        30,  4.0),
    ("Service Request — Standard",                      "Service Request", 40,  0.5),
    ("Service Request — Complex",                       "Service Request", 50,  2.0),
    ("Change Request — Standard",                       "Change",          60,  1.0),
    ("Change Request — Emergency",                      "Change",          70,  2.0),
    ("Problem Ticket (root cause investigation)",        "Problem",         80,  3.0),
    ("Monitoring Alert (actioned)",                     "Other",           90,  0.25),
    ("Patching Task",                                   "Other",          100,  1.0),
    ("Security / Compliance Task",                      "Other",          110,  2.0),
    ("Backup / Recovery Task",                          "Other",          120,  0.5),
    ("Cost Optimisation Task",                          "Other",          130,  1.5),
]


# ---------------------------------------------------------------------------
# 6. Estimation Coefficients
# ---------------------------------------------------------------------------

COEFFICIENTS = [
    # key, value, category, editable, description
    ("L1_hrs_per_activity_month", 8.0, "complexity", True,
     "Average hours/month to perform an L1 (routine) activity"),
    ("L2_hrs_per_activity_month", 20.0, "complexity", True,
     "Average hours/month to perform an L2 (standard) activity"),
    ("L3_hrs_per_activity_month", 40.0, "complexity", True,
     "Average hours/month to perform an L3 (complex) activity"),
    ("SME_hrs_per_activity_month", 60.0, "complexity", True,
     "Average hours/month to perform an SME-level activity"),
    ("working_hours_per_month", 160.0, "overhead", False,
     "Standard working hours per FTE per month (not editable)"),
    ("overhead_factor", 1.15, "overhead", True,
     "15% overhead uplift for meetings, admin, and handoffs"),
    ("fte_buffer_pct", 0.10, "overhead", True,
     "10% buffer added to raw FTE estimates to absorb variability"),
    ("ec2_resources_per_fte", 200.0, "cloud", True,
     "EC2 instances a single FTE can manage sustainably"),
    ("azure_vm_resources_per_fte", 150.0, "cloud", True,
     "Azure VMs a single FTE can manage sustainably"),
    ("ecs_resources_per_fte", 1000.0, "cloud", True,
     "ECS containers per FTE (highly automated workload)"),
    ("rds_resources_per_fte", 50.0, "cloud", True,
     "RDS database instances per FTE"),
    ("fsx_resources_per_fte", 80.0, "cloud", True,
     "FSx file system instances per FTE"),
    ("vmss_resources_per_fte", 30.0, "cloud", True,
     "VMSS scale sets per FTE (complex multi-instance management)"),
]


# ---------------------------------------------------------------------------
# Main seeding logic
# ---------------------------------------------------------------------------

def seed(session) -> dict:
    counts = {}

    # --- Activity Categories ---
    cat_map = {}
    for idx, cat_name in enumerate(CATEGORIES, start=1):
        obj, created = get_or_create(
            session, ActivityCategory,
            defaults={"sort_order": idx},
            name=cat_name,
        )
        cat_map[cat_name] = obj
    session.flush()
    counts["activity_categories"] = session.query(ActivityCategory).count()

    # --- Activities ---
    # NOTE: Activities are seeded by the Excel importer (source of truth).
    # Seeding them here would cause duplicates because the Excel uses
    # different (more descriptive) names than the reference list below.
    # The importer's commit_import() does an upsert-by-name so running
    # this seed before the import is safe — activities count starts at 0.
    counts["activities"] = session.query(Activity).count()

    # --- Cloud Resource Types ---
    for idx, (name, cloud, sort) in enumerate(CLOUD_RESOURCE_TYPES, start=1):
        get_or_create(
            session, CloudResourceType,
            defaults={"cloud_layer": cloud, "sort_order": sort},
            name=name,
        )
    session.flush()
    counts["cloud_resource_types"] = session.query(CloudResourceType).count()

    # --- Automation Types ---
    for name, color, icon in AUTOMATION_TYPES:
        get_or_create(
            session, AutomationType,
            defaults={"color": color, "icon": icon},
            name=name,
        )
    session.flush()
    counts["automation_types"] = session.query(AutomationType).count()

    # --- Ticket Types ---
    for name, category, sort, effort in TICKET_TYPES:
        get_or_create(
            session, TicketType,
            defaults={"category": category, "sort_order": sort, "effort_hrs": effort},
            name=name,
        )
    session.flush()
    counts["ticket_types"] = session.query(TicketType).count()

    # --- Estimation Coefficients ---
    for key, value, category, editable, description in COEFFICIENTS:
        get_or_create(
            session, EstimationCoefficient,
            defaults={
                "value": value,
                "category": category,
                "editable": editable,
                "description": description,
            },
            key=key,
        )
    session.flush()
    counts["estimation_coefficients"] = session.query(EstimationCoefficient).count()

    # --- Band Rates ---
    DEFAULT_BAND_RATES = [
        ("A1", 2500.0),
        ("A2", 3200.0),
        ("A3", 4200.0),
        ("B1", 5500.0),
        ("B2", 7000.0),
        ("B3", 9000.0),
    ]
    for band, monthly_rate in DEFAULT_BAND_RATES:
        get_or_create(
            session, BandRate,
            defaults={"monthly_rate_usd": monthly_rate, "currency": "USD"},
            band=band,
        )
    session.flush()
    counts["band_rates"] = session.query(BandRate).count()

    return counts


if __name__ == "__main__":
    print("Creating tables...")
    create_tables()
    print("Tables created.")

    session = SessionLocal()
    try:
        print("\nSeeding reference data...")
        counts = seed(session)
        session.commit()
        print("\nSeed complete. Row counts:")
        for table, count in counts.items():
            print(f"  {table:<35} {count:>4} rows")
    except Exception as exc:
        session.rollback()
        print(f"\nERROR during seed: {exc}")
        raise
    finally:
        session.close()
