# Risk Compass — PlantUML Diagrams (English)

This folder contains every diagram from the PFE report (`rapport_pfe.tex` /
`docs/diagrams.mermaid`), redrawn in **PlantUML** and translated to **English**.
Each file renders as a standalone diagram — open with any PlantUML viewer
(VS Code "PlantUML" extension, IntelliJ plugin, or https://www.plantuml.com/plantuml).

| File | Report reference | Diagram type |
|---|---|---|
| `fig1_3_gantt_planning.puml` | Figure 1.3 | Gantt chart — project planning |
| `ch1_tprm_risk_lifecycle.puml` | Chapter 1 (context) | State diagram — TPRM risk lifecycle |
| `fig1_4_tprm_pillars.puml` | Figure 1.4 | WBS — TPRM operational framework & pillars |
| `fig2_1_usecase_global_overview.puml` | Figure 2.1 | Use case — global overview |
| `fig2_2_usecase_administrator.puml` | Figure 2.2 | Use case — Administrator role |
| `fig2_3_usecase_consultant.puml` | Figure 2.3 | Use case — Consultant role |
| `fig2_4_usecase_client.puml` | Figure 2.4 | Use case — Client role |
| `fig2_5_usecase_supplier_portal.puml` | Figure 2.5 | Use case — Supplier portal |
| `activity_client_onboarding.puml` | Supplementary | Activity — client onboarding & validation |
| `fig2_6_activity_tprm_evaluation.puml` | Figure 2.6 | Activity (swimlanes) — full TPRM evaluation process |
| `fig2_7_evaluation_flow_states.puml` | Figure 2.7 | State — evaluation flow (6 steps & transitions) |
| `fig2_8_class_diagram_services.puml` | Figure 2.8 | Class — business services |
| `fig2_9_sequence_osint.puml` | Figure 2.9 | Sequence — OSINT intelligence collection |
| `fig2_10_sequence_questionnaire_workflow.puml` | Figure 2.10 | Sequence — supplier questionnaire workflow |
| `fig2_11_state_evaluation_lifecycle.puml` | Figure 2.11 | State — evaluation lifecycle (`tprm_evaluations`) |
| `state_client_request.puml` | Supplementary | State — client access request (`client_requests`) |
| `fig2_12_decision_tree_tprm.puml` | Figure 2.12 | Activity — TPRM decision tree |
| `fig2_13_risk_composite_architecture.puml` | Figure 2.13 | Component — composite risk score architecture |
| `fig3_1_technical_architecture.puml` | Figure 3.1 | Component — 3-layer technical architecture |
| `fig3_2_deployment_diagram.puml` | Figure 3.2 | Deployment — Vercel + Supabase Cloud |

## Rendering

```bash
# Render every diagram to PNG (requires the PlantUML jar + Graphviz)
java -jar plantuml.jar *.puml

# Or render a single diagram to SVG
java -jar plantuml.jar -tsvg fig2_8_class_diagram_services.puml
```

## Notes

- All diagrams use a shared light skin (`skinparam backgroundColor white`,
  flat borders, no shadows) for a consistent, presentation-ready look.
- Layout direction was chosen per diagram to avoid wide, sprawling renders:
  top-to-bottom for activity/state/class diagrams, `left to right direction`
  only for the compact use-case and architecture diagrams where it mirrors
  the original report figures.
- Content (actors, use cases, steps, weights, thresholds) matches the
  French source 1:1 — only labels and identifiers were translated.
