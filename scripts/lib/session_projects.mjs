const toPosixPath = value => String(value ?? '').replaceAll('\\', '/').replace(/\/+/g, '/').replace(/\/$/, '')

export const normalize_project_path = value => toPosixPath(value).toLowerCase()

export const is_same_project = (leftPath, rightPath) => {
  const left = normalize_project_path(leftPath)
  const right = normalize_project_path(rightPath)
  return Boolean(left) && left === right
}

export const get_project_match_score = (sessionProject, currentProject) => {
  const left = normalize_project_path(sessionProject)
  const right = normalize_project_path(currentProject)
  if (!left || !right) return 0
  if (left === right) return 3
  if (left.startsWith(right + '/')) return 2
  if (right.startsWith(left + '/')) return 2
  return 0
}

export const is_project_visible = (sessionProject, currentProject, allProjects = false) => {
  if (allProjects) return true
  return get_project_match_score(sessionProject, currentProject) > 0
}

export const shorten_project_path = value => {
  const normalized = toPosixPath(value)
  if (!normalized) return '(unknown)'
  const segments = normalized.split('/')
  return segments.slice(-3).join('/')
}
