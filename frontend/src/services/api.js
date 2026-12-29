
const API_BASE_URL = "http://127.0.0.1:8000";

export async function getProjects() {
  const response = await fetch(`${API_BASE_URL}/projects`);

  if (!response.ok) {
    throw new Error("Unable to fetch projects");
  }

  return response.json();
}

export async function createProject(projectData) {
  const response = await fetch(`${API_BASE_URL}/projects`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(projectData),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || "Unable to create project");
  }

  return response.json();
}

export async function uploadFile(projectId, documentType, file) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(
    `${API_BASE_URL}/projects/${projectId}/uploads?document_type=${encodeURIComponent(documentType)}`,
    {
      method: "POST",
      body: formData,
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || "File upload failed");
  }

  return response.json();
}

export async function getProjectUploads(projectId) {
  const response = await fetch(
    `${API_BASE_URL}/projects/${projectId}/uploads`
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || "Unable to load project evidence");
  }

  return response.json();
}

export async function analyzeProject(projectId) {
  const response = await fetch(
    `${API_BASE_URL}/projects/${projectId}/analyze`,
    {
      method: "POST",
    }
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.detail || "Project analysis failed");
  }

  return result;
}
