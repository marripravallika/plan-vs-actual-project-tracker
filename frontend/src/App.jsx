
import { useEffect, useRef, useState } from "react";
import {
  getProjects,
  createProject,
  uploadFile,
  getProjectUploads,
  analyzeProject,
} from "./services/api";

const REPORT_SECTIONS = [
  "COMPLETED WORK",
  "WORK IN PROGRESS",
  "MISSING OR DELAYED WORK",
  "POSSIBLE DISCREPANCIES",
  "RISKS AND CONCERNS",
  "RECOMMENDED ACTIONS",
  "OVERALL ASSESSMENT",
];

function parseAnalysis(report) {
  if (!report) return [];

  const normalized = report.replace(/\r\n/g, "\n");

  const headings = ["PROJECT ANALYSIS", ...REPORT_SECTIONS];

  const escaped = headings.map((heading) =>
    heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  );

  const headingPattern = new RegExp(
    `^\\s*(${escaped.join("|")})\\s*:?\\s*$`,
    "gim"
  );

  const matches = [...normalized.matchAll(headingPattern)];

  if (matches.length === 0) {
    return [
      {
        heading: "PROJECT ANALYSIS",
        content: normalized.trim(),
      },
    ];
  }

  const sections = [];

  for (let index = 0; index < matches.length; index++) {
    const match = matches[index];
    const heading = match[1].trim().toUpperCase();

    if (!REPORT_SECTIONS.includes(heading)) continue;

    const start = match.index + match[0].length;
    const end =
      index + 1 < matches.length
        ? matches[index + 1].index
        : normalized.length;

    sections.push({
      heading,
      content: normalized.slice(start, end).trim(),
    });
  }

  return sections;
}

function ReportContent({ content }) {
  const lines = content.split("\n");

  return (
    <div className="report-section-content">
      {lines.map((line, index) => {
        const trimmed = line.trim();

        if (!trimmed) {
          return <div key={index} className="report-line-space" />;
        }

        if (/^[-*•]\s+/.test(trimmed)) {
          return (
            <p className="report-bullet" key={index}>
              <span>•</span>
              {trimmed.replace(/^[-*•]\s+/, "")}
            </p>
          );
        }

        if (/^\d+[.)]\s+/.test(trimmed)) {
          return (
            <p className="report-bullet" key={index}>
              <span>{trimmed.match(/^\d+[.)]/)[0]}</span>
              {trimmed.replace(/^\d+[.)]\s+/, "")}
            </p>
          );
        }

        return <p key={index}>{trimmed}</p>;
      })}
    </div>
  );
}

function App() {
  const [projects, setProjects] = useState([]);
  const [projectName, setProjectName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [selectedProject, setSelectedProject] = useState(null);
  const [analysis, setAnalysis] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeSection, setActiveSection] = useState("dashboard");
  const [uploads, setUploads] = useState([]);
  const [uploadsLoading, setUploadsLoading] = useState(false);

  // Prevent older project requests from overwriting newer results.
  const uploadsRequestId = useRef(0);
  const activeProjectId = useRef(null);

  async function loadProjects() {
    try {
      const data = await getProjects();
      setProjects(data);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadUploads(projectId) {
    if (!projectId) return;

    const requestId = ++uploadsRequestId.current;

    setUploads([]);
    setUploadsLoading(true);

    try {
      const data = await getProjectUploads(projectId);

      if (requestId !== uploadsRequestId.current) return;

      const projectUploads = Array.isArray(data)
        ? data.filter(
            (file) =>
              Number(file.project_id) === Number(projectId)
          )
        : [];

      setUploads(projectUploads);
    } catch (error) {
      if (requestId !== uploadsRequestId.current) return;

      setUploads([]);
      setMessage(error.message);
    } finally {
      if (requestId === uploadsRequestId.current) {
        setUploadsLoading(false);
      }
    }
  }

  useEffect(() => {
    loadProjects();
  }, []);

  useEffect(() => {
    if (selectedProject) {
      loadUploads(selectedProject.id);
    } else {
      uploadsRequestId.current += 1;
      setUploads([]);
      setUploadsLoading(false);
    }
  }, [selectedProject]);

  function navigateTo(sectionId) {
    setActiveSection(sectionId);
    document.getElementById(sectionId)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function handleCreateProject(event) {
    event.preventDefault();

    if (!projectName.trim()) return;

    setBusy(true);
    setMessage("");

    try {
      await createProject({
        name: projectName.trim(),
        description: description.trim(),
      });

      setProjectName("");
      setDescription("");
      setMessage("New project added to your studio archive.");

      await loadProjects();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpload(event, documentType) {
    const file = event.target.files?.[0];
    const projectId = selectedProject?.id;

    if (!file || !projectId) return;

    setBusy(true);
    setMessage("");

    try {
      await uploadFile(projectId, documentType, file);

      if (Number(activeProjectId.current) === Number(projectId)) {
        setMessage(`${file.name} added to the project evidence archive.`);
        await loadUploads(projectId);
      } else {
        setMessage(`${file.name} uploaded to its original project.`);
      }
    } catch (error) {
      setMessage(`Upload failed: ${error.message}`);
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  async function handleAnalysis() {
    if (!selectedProject) return;

    setBusy(true);
    setAnalysis("");
    setMessage("Preparing the project comparison...");

    try {
      const result = await analyzeProject(selectedProject.id);

      const report =
        typeof result === "string"
          ? result
          : result.analysis ||
            result.report ||
            result.detail ||
            JSON.stringify(result, null, 2);

      setAnalysis(report);
      setMessage("Analysis returned successfully.");
      navigateTo("analysis-reports");
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
    }
  }

  function selectProject(project) {
    activeProjectId.current = project.id;

    // Invalidate any pending request for the previous project.
    uploadsRequestId.current += 1;

    setSelectedProject(project);
    setAnalysis("");
    setUploads([]);
    setUploadsLoading(false);
    setMessage("");

    navigateTo("project-workspace");
  }

  function formatDate(dateValue) {
    if (!dateValue) return "DATE NOT RECORDED";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) return dateValue;

    return date.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  function getDocumentLabel(type) {
    const labels = {
      plan: "ORIGINAL PLAN",
      progress: "PROGRESS REPORT",
      evidence: "PHOTO EVIDENCE",
    };

    return labels[type] || type?.toUpperCase() || "DOCUMENT";
  }

  const navigation = [
    { id: "dashboard", number: "01", label: "Studio overview" },
    { id: "projects", number: "02", label: "Project archive" },
    { id: "project-workspace", number: "03", label: "Working table" },
    { id: "analysis-reports", number: "04", label: "Review & findings" },
  ];

  const reportSections = parseAnalysis(analysis);

  return (
    <div className="studio-shell">
      <aside className="studio-sidebar">
        <div className="brand-lockup">
          <div className="brand-mark">
            <span />
            <span />
            <span />
          </div>
          <div>
            <div className="brand-name">
              realitycheck<span>®</span>
            </div>
            <div className="brand-subtitle">PROJECT RESEARCH STUDIO</div>
          </div>
        </div>

        <div className="sidebar-rule" />
        <div className="side-caption">WORKSPACE / NAVIGATION</div>

        <nav className="studio-nav">
          {navigation.map((item) => (
            <button
              key={item.id}
              onClick={() => navigateTo(item.id)}
              className={`nav-link ${
                activeSection === item.id ? "nav-link-active" : ""
              }`}
            >
              <span className="nav-number">{item.number}</span>
              <span>{item.label}</span>
              {activeSection === item.id && (
                <span className="nav-indicator" />
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-sketch">
          <div className="sketch-label">FIG. 01 / FIELD STUDY</div>
          <svg viewBox="0 0 210 130" role="img" aria-label="Architectural line drawing">
            <path d="M18 105 L18 53 L88 15 L158 53 L158 105 Z" />
            <path d="M18 53 L88 91 L158 53" />
            <path d="M88 15 L88 91" />
            <path d="M42 66 L42 105 M65 78 L65 105 M112 78 L112 105 M135 66 L135 105" />
            <path d="M7 112 L170 112 M88 8 L88 1 M177 53 L190 53" />
            <path d="M171 47 L177 53 L171 59" />
            <path d="M10 48 L18 53 L10 58" />
          </svg>
          <p>Observe. Document. Compare.</p>
        </div>

        <div className="sidebar-bottom">
          <span className="status-dot" />
          LOCAL WORKSPACE
          <span className="sidebar-version">V.01</span>
        </div>
      </aside>

      <main className="studio-main">
        <div className="top-strip">
          <span>INDEPENDENT PROJECT REVIEW / 2026</span>
          <span className="top-strip-right">DESIGN × EVIDENCE × REALITY</span>
        </div>

        <section id="dashboard" className="hero-section section-anchor">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-line" />
              YOUR PROJECTS, UNDER THE LENS
            </div>
            <h1>
              Plans are
              <br />
              <span>drawn.</span> Reality
              <br />
              is <em>measured.</em>
            </h1>
            <p className="hero-description">
              A working space to examine the distance between what was
              intended and what actually took place.
            </p>
            <button
              className="primary-button"
              onClick={() => navigateTo("projects")}
            >
              Explore project archive <span>↗</span>
            </button>
          </div>

          <div className="hero-drawing">
            <div className="drawing-topline">
              <span>DRAWING NO. RC—001</span>
              <span>NOT TO SCALE</span>
            </div>
            <svg
              className="architecture-drawing"
              viewBox="0 0 470 390"
              role="img"
              aria-label="Conceptual architectural drawing with measurement lines"
            >
              <defs>
                <pattern
                  id="blueprint-grid"
                  width="20"
                  height="20"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M20 0H0V20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth=".45"
                    opacity=".22"
                  />
                </pattern>
              </defs>
              <rect
                x="0"
                y="0"
                width="470"
                height="390"
                fill="url(#blueprint-grid)"
              />
              <g fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M82 280V112L220 35L365 112V280Z" />
                <path d="M82 112L220 193L365 112" />
                <path d="M220 35V193" />
                <path d="M82 280L220 360L365 280" />
                <path d="M220 193V360" />
                <path d="M125 137V255M165 160V278M275 160V278M320 137V255" />
                <path d="M125 137L165 160M275 160L320 137" />
                <path d="M125 255L165 278M275 278L320 255" />
                <path d="M220 35L220 15M82 112L55 112M365 112L390 112" strokeDasharray="4 4" />
                <path d="M55 100V292M48 112H62M48 280H62" />
                <path d="M82 300H365M82 294V306M365 294V306" />
              </g>
              <g fill="currentColor" fontSize="10" fontFamily="monospace">
                <text x="26" y="198" transform="rotate(-90 26 198)">
                  SECTION A—A
                </text>
                <text x="191" y="321">FRONT ELEVATION</text>
                <text x="396" y="115">01</text>
                <text x="220" y="11" textAnchor="middle">N</text>
              </g>
              <g fill="none" stroke="#e6bd42" strokeWidth="2">
                <circle cx="320" cy="137" r="19" />
                <path d="M337 122L388 79L430 79" />
              </g>
              <g fill="#e6bd42" fontSize="10" fontFamily="monospace">
                <text x="392" y="70">CHECK POINT</text>
              </g>
            </svg>
            <div className="drawing-note">
              <span>✳</span> Every plan leaves a trace.
            </div>
            <div className="drawing-stamp">
              FIELD<br />NOTES
            </div>
          </div>

          <div className="hero-index">01 — 04 / STUDIO INDEX</div>
        </section>

        <section className="stats-band" aria-label="Workspace statistics">
          <div className="stat-block">
            <span className="stat-label">ARCHIVE / TOTAL PROJECTS</span>
            <strong>{projects.length.toString().padStart(2, "0")}</strong>
            <span className="stat-foot">Registered in this workspace</span>
          </div>
          <div className="stat-block">
            <span className="stat-label">ANALYSIS ENGINE</span>
            <strong className="stat-engine">GEMMA 4</strong>
            <span className="stat-foot">Google DeepMind model integration</span>
          </div>
          <div className="stat-block">
            <span className="stat-label">REVIEW METHOD</span>
            <strong className="stat-method">PLAN / PROOF</strong>
            <span className="stat-foot">Evidence-led comparison</span>
          </div>
        </section>

        {message && (
          <div className="notice-strip" role="status">
            <span className="notice-mark">!</span>
            {message}
            <button
              onClick={() => setMessage("")}
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}

        <section id="projects" className="archive-section section-anchor">
          <div className="section-heading">
            <div>
              <div className="eyebrow">02 / THE ARCHIVE</div>
              <h2>Projects on the table<span>.</span></h2>
            </div>
            <div className="section-side-note">
              A catalogue of intentions<br />and their outcomes.
            </div>
          </div>

          <div className="archive-layout">
            <form className="create-sheet" onSubmit={handleCreateProject}>
              <div className="sheet-topline">
                <span>NEW ENTRY</span>
                <span>FORM / 001</span>
              </div>
              <div className="sheet-pencil">✳</div>
              <h3>
                Start a new<br /><em>investigation.</em>
              </h3>
              <label htmlFor="project-name">PROJECT TITLE</label>
              <input
                id="project-name"
                value={projectName}
                onChange={(event) => setProjectName(event.target.value)}
                placeholder="e.g. Community Centre"
                required
              />
              <label htmlFor="project-description">SHORT DESCRIPTION</label>
              <textarea
                id="project-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What was this project meant to achieve?"
                rows="3"
              />
              <button className="ink-button" type="submit" disabled={busy}>
                {busy ? "ADDING ENTRY..." : "ADD TO ARCHIVE"} <span>↗</span>
              </button>
              <div className="sheet-footer">
                REALITYCHECK / PROJECT REGISTER
              </div>
            </form>

            <div className="archive-list">
              <div className="archive-list-header">
                <span>PROJECT REGISTER</span>
                <span>{projects.length} ENTRIES</span>
              </div>

              {loading ? (
                <div className="empty-archive">Reading the archive...</div>
              ) : projects.length === 0 ? (
                <div className="empty-archive">
                  <span className="empty-cross">＋</span>
                  <p>No entries yet.</p>
                  <span>Create your first project to begin.</span>
                </div>
              ) : (
                projects.map((project, index) => (
                  <button
                    key={project.id}
                    className={`archive-row ${
                      selectedProject?.id === project.id
                        ? "archive-row-selected"
                        : ""
                    }`}
                    onClick={() => selectProject(project)}
                  >
                    <span className="archive-row-number">
                      {(index + 1).toString().padStart(2, "0")}
                    </span>
                    <span className="archive-row-main">
                      <strong>{project.name}</strong>
                      <small>
                        {project.description || "DESCRIPTION NOT RECORDED"}
                      </small>
                    </span>
                    <span className="archive-row-tag">
                      {selectedProject?.id === project.id
                        ? "OPEN"
                        : "VIEW FILE"}
                    </span>
                    <span className="archive-row-arrow">↗</span>
                  </button>
                ))
              )}

              <div className="archive-list-footer">
                <span>END OF REGISTER</span>
                <span>RC / 2026</span>
              </div>
            </div>
          </div>
        </section>

        <section
          id="project-workspace"
          className="workspace-section section-anchor"
        >
          <div className="section-heading">
            <div>
              <div className="eyebrow">03 / THE WORKING TABLE</div>
              <h2>Bring the evidence<span>.</span></h2>
            </div>
            <div className="section-side-note">
              Original documents.<br />Progress records. Field evidence.
            </div>
          </div>

          {!selectedProject ? (
            <div className="workspace-empty">
              <div className="empty-drawing">⌖</div>
              <h3>Nothing on the table yet.</h3>
              <p>
                Choose a project from the archive to open its working file.
              </p>
              <button
                className="text-button"
                onClick={() => navigateTo("projects")}
              >
                GO TO PROJECT ARCHIVE ↗
              </button>
            </div>
          ) : (
            <div className="working-file">
              <div className="file-header">
                <div>
                  <span className="file-kicker">
                    ACTIVE PROJECT FILE / ID {selectedProject.id}
                  </span>
                  <h3>{selectedProject.name}</h3>
                  <p>
                    {selectedProject.description ||
                      "No project description recorded."}
                  </p>
                </div>
                <div className="file-seal">
                  UNDER<br />REVIEW
                </div>
              </div>

              <div className="evidence-grid">
                <label className="evidence-slot">
                  <span className="evidence-number">A / 01</span>
                  <span className="evidence-icon">▤</span>
                  <strong>Original plan</strong>
                  <small>PDF or TXT document</small>
                  <span className="evidence-action">SELECT FILE +</span>
                  <input
                    type="file"
                    accept=".pdf,.txt"
                    onChange={(event) => handleUpload(event, "plan")}
                    disabled={busy}
                  />
                </label>

                <label className="evidence-slot">
                  <span className="evidence-number">B / 02</span>
                  <span className="evidence-icon">▧</span>
                  <strong>Progress report</strong>
                  <small>PDF or TXT document</small>
                  <span className="evidence-action">SELECT FILE +</span>
                  <input
                    type="file"
                    accept=".pdf,.txt"
                    onChange={(event) => handleUpload(event, "progress")}
                    disabled={busy}
                  />
                </label>

                <label className="evidence-slot evidence-slot-photo">
                  <span className="evidence-number">C / 03</span>
                  <span className="evidence-icon">▧</span>
                  <strong>Photo evidence</strong>
                  <small>JPG or PNG image</small>
                  <span className="evidence-action">SELECT IMAGE +</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png"
                    onChange={(event) => handleUpload(event, "evidence")}
                    disabled={busy}
                  />
                </label>
              </div>

              <div className="file-instruction">
                <span>NOTE / 01</span>
                <p>
                  Upload the original plan and progress records before
                  requesting a comparison. Uploaded photographs are stored
                  as evidence; image-based AI interpretation is not yet
                  implemented.
                </p>
              </div>

              <div className="evidence-register">
                <div className="evidence-register-heading">
                  <div>
                    <span className="file-kicker">
                      DOCUMENTATION / REGISTER
                    </span>
                    <h3>Evidence on file<span>.</span></h3>
                  </div>

                  <button
                    className="text-button"
                    onClick={() => loadUploads(selectedProject.id)}
                    disabled={uploadsLoading}
                  >
                    {uploadsLoading ? "REFRESHING..." : "↻ REFRESH"}
                  </button>
                </div>

                <div className="evidence-register-count">
                  {uploads.length.toString().padStart(2, "0")} FILES REGISTERED
                </div>

                {uploadsLoading && uploads.length === 0 ? (
                  <div className="empty-archive">
                    Reading project documents...
                  </div>
                ) : uploads.length === 0 ? (
                  <div className="empty-archive">
                    <span className="empty-cross">＋</span>
                    <p>No evidence uploaded yet.</p>
                    <span>
                      Files added above will appear in this register.
                    </span>
                  </div>
                ) : (
                  <div className="uploaded-file-list">
                    {uploads.map((file) => (
                      <div className="uploaded-file-row" key={file.id}>
                        <div className="uploaded-file-icon">▤</div>

                        <div className="uploaded-file-details">
                          <strong>{file.file_name}</strong>
                          <small>
                            {getDocumentLabel(file.document_type)}
                            {" / "}
                            {formatDate(file.created_at)}
                          </small>
                        </div>

                        <span className="uploaded-file-type">
                          {file.file_type
                            ?.replace(".", "")
                            .toUpperCase() || "FILE"}
                        </span>

                        <span className="uploaded-file-status">ON FILE</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                className="analysis-button"
                onClick={handleAnalysis}
                disabled={busy}
              >
                <span className="analysis-button-icon">⌕</span>
                {busy ? "PROCESSING..." : "COMPARE PLAN WITH PROGRESS"}
                <span className="analysis-button-arrow">↗</span>
              </button>
            </div>
          )}
        </section>

        <section
          id="analysis-reports"
          className="report-section section-anchor"
        >
          <div className="section-heading">
            <div>
              <div className="eyebrow">04 / REVIEW & FINDINGS</div>
              <h2>The review sheet<span>.</span></h2>
            </div>
            <div className="section-side-note">
              Findings must be grounded<br />in the available evidence.
            </div>
          </div>

          <div className="report-paper">
            <div className="report-paper-top">
              <span>REALITYCHECK / ANALYSIS RECORD</span>
              <span>CONFIDENTIAL — PROJECT REVIEW</span>
            </div>

            {selectedProject ? (
              <>
                <div className="report-title-row">
                  <div>
                    <span className="report-kicker">SUBJECT OF REVIEW</span>
                    <h3>{selectedProject.name}</h3>
                  </div>
                  <div className="report-index">
                    RC—{String(selectedProject.id).padStart(3, "0")}
                  </div>
                </div>

                {analysis ? (
                  <div className="report-content">
                    {reportSections.map((section, index) => (
                      <article
                        className="report-finding"
                        key={`${section.heading}-${index}`}
                      >
                        <div className="report-finding-number">
                          {String(index + 1).padStart(2, "0")}
                        </div>
                        <div className="report-finding-body">
                          <h4>{section.heading}</h4>
                          <ReportContent content={section.content} />
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="report-placeholder">
                    <div className="placeholder-symbol">✳</div>
                    <h4>Awaiting findings.</h4>
                    <p>
                      No report is available in this session yet. Add the
                      project documents and request a comparison.
                    </p>
                    <button
                      className="text-button"
                      onClick={() => navigateTo("project-workspace")}
                    >
                      RETURN TO WORKING TABLE ↗
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="report-placeholder">
                <div className="placeholder-symbol">⌖</div>
                <h4>No project selected.</h4>
                <p>Choose a project to see its review sheet.</p>
                <button
                  className="text-button"
                  onClick={() => navigateTo("projects")}
                >
                  SELECT A PROJECT ↗
                </button>
              </div>
            )}

            <div className="report-paper-bottom">
              <span>OBSERVE CAREFULLY / CONCLUDE RESPONSIBLY</span>
              <span>END OF SHEET</span>
            </div>
          </div>
        </section>

        <footer className="studio-footer">
          <div className="footer-brand">
            realitycheck<span>®</span>
          </div>
          <p>THE DISTANCE BETWEEN INTENTION AND REALITY.</p>
          <span>DESIGNED TO QUESTION. BUILT TO VERIFY.</span>
        </footer>
      </main>
    </div>
  );
}

export default App;
