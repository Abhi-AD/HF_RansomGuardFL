\# RansomGuard FL



\*\*Collaborative ransomware detection using federated learning.\*\*



RansomGuard FL lets multiple computers train a shared ransomware detector without sending their raw activity logs to a central server. Each machine learns from its own data and shares only model updates.



> \*\*Status:\*\* hackathon prototype in planning. This is a research demonstration, not a production security product.



\## Why ransomware?



Ransomware is malicious software that encrypts a victim's files and demands payment to restore them. Many groups also steal data and threaten to publish it.



The threat is growing. Black Kite counted 6,046 publicly disclosed victims between April 2024 and March 2025, \*\*123% more than two years earlier\*\* (\[Black Kite, 2025](https://blackkite.com/report/2025-ransomware-report/attack-data); \[summary](https://www.hipaajournal.com/ransomware-attacks-increase-123-2-years/)). Trackers count differently, and many attacks are never reported.



\## The problem



A model trained on one machine may miss attack patterns it has never seen. Pooling logs from many machines could help, but it raises privacy, compliance and data-governance concerns.



\## How it works



1\. \*\*Extract:\*\* each client turns local activity into behavioral features, such as file-change rates, process indicators and entropy changes.

2\. \*\*Train:\*\* each client trains the model on its own data.

3\. \*\*Share:\*\* clients send model updates, not raw logs, to the coordinator over TLS.

4\. \*\*Combine:\*\* the coordinator validates the updates and averages them with Federated Averaging (FedAvg).

5\. \*\*Detect:\*\* clients receive the improved model, score activity locally and raise alerts.



\## Planned features



\- A federated coordinator with at least three simulated clients

\- A classifier that separates benign from ransomware-like activity

\- A dashboard for clients, training rounds, metrics and alerts

\- A comparison of federated and local-only models on the same test data



\## Proposed tech stack



| Area | Technology |

|---|---|

| Machine learning | Python, PyTorch, scikit-learn |

| Federated learning | Flower (FedAvg) |

| Backend | FastAPI/RESTAPI SQLite |

| Dashboard | React |

| Deployment | Docker |



\## Safety and limitations



\- The project uses public or synthetic data. \*\*It never runs live ransomware.\*\*

\- Federated learning reduces raw-data sharing but does not guarantee privacy, because model updates can still leak information.

\- Secure aggregation, differential privacy and stronger defenses against poisoned updates are planned as future work.

