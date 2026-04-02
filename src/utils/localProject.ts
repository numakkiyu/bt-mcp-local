import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

export type ProjectInspection = {
  projectPath: string;
  languages: string[];
  frameworks: string[];
  deploymentModes: string[];
  packageManager: string | null;
  buildCommand: string | null;
  outputDirectories: string[];
  recommendedPanelType: "PHP" | "HTML" | "Node" | "Python" | "Docker";
  notes: string[];
};

type PackageJson = {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  packageManager?: string;
};

export function inspectProject(projectPath: string): ProjectInspection {
  const packageJsonPath = join(projectPath, "package.json");
  const composerJsonPath = join(projectPath, "composer.json");
  const pyprojectPath = join(projectPath, "pyproject.toml");
  const requirementsPath = join(projectPath, "requirements.txt");
  const dockerfilePath = join(projectPath, "Dockerfile");

  const frameworks = new Set<string>();
  const languages = new Set<string>();
  const deploymentModes = new Set<string>();
  const outputDirectories = new Set<string>();
  const notes: string[] = [];

  let packageManager: string | null = null;
  let buildCommand: string | null = null;
  let recommendedPanelType: ProjectInspection["recommendedPanelType"] = "HTML";

  if (existsSync(packageJsonPath)) {
    languages.add("javascript");
    const packageJson = parseJsonFile<PackageJson>(packageJsonPath);
    const deps = {
      ...(packageJson?.dependencies ?? {}),
      ...(packageJson?.devDependencies ?? {})
    };
    packageManager = detectPackageManager(projectPath, packageJson?.packageManager);
    buildCommand = packageJson?.scripts?.build ? `${packageManager ?? "npm"} run build` : null;

    if ("next" in deps) {
      frameworks.add("nextjs");
      deploymentModes.add("docker");
      notes.push("Next.js should default to Docker or a dedicated Node runtime. Only switch to static deployment when the project supports export.");
      recommendedPanelType = "Docker";
      outputDirectories.add(".next");
      outputDirectories.add("out");
    }
    if ("nuxt" in deps || "nuxt3" in deps) {
      frameworks.add("nuxt");
      deploymentModes.add("docker");
      recommendedPanelType = "Docker";
      outputDirectories.add(".output");
    }
    if ("vite" in deps) {
      frameworks.add("vite");
      deploymentModes.add("static");
      recommendedPanelType = "HTML";
      outputDirectories.add("dist");
    }
    if ("react" in deps) {
      frameworks.add("react");
    }
    if ("vue" in deps) {
      frameworks.add("vue");
    }
    if ("svelte" in deps || "@sveltejs/kit" in deps) {
      frameworks.add("svelte");
      deploymentModes.add("@sveltejs/kit" in deps ? "docker" : "static");
      recommendedPanelType = "@sveltejs/kit" in deps ? "Docker" : recommendedPanelType;
    }
  }

  if (existsSync(composerJsonPath)) {
    languages.add("php");
    deploymentModes.add("php");
    recommendedPanelType = "PHP";
    const composerJson = parseJsonFile<Record<string, Record<string, string>>>(composerJsonPath);
    const deps = {
      ...(composerJson?.require ?? {}),
      ...(composerJson?.["require-dev"] ?? {})
    };
    if ("laravel/framework" in deps) {
      frameworks.add("laravel");
      notes.push("Laravel should use a PHP site, with the runtime directory set to /public.");
    } else {
      frameworks.add("php");
    }
  }

  if (existsSync(pyprojectPath) || existsSync(requirementsPath)) {
    languages.add("python");
    deploymentModes.add("docker");
    recommendedPanelType = recommendedPanelType === "PHP" ? recommendedPanelType : "Python";
    notes.push("For the first version, Python web projects should use Docker or reverse proxy mode instead of exposing arbitrary Python operations directly.");
  }

  if (existsSync(dockerfilePath)) {
    frameworks.add("dockerfile");
    deploymentModes.add("docker");
    recommendedPanelType = "Docker";
  }

  if (looksLikeStaticSite(projectPath)) {
    frameworks.add("static");
    deploymentModes.add("static");
    if (recommendedPanelType !== "PHP" && recommendedPanelType !== "Docker") {
      recommendedPanelType = "HTML";
    }
    outputDirectories.add(".");
  }

  if (deploymentModes.size === 0) {
    deploymentModes.add("static");
  }

  if (outputDirectories.size === 0) {
    for (const candidate of ["dist", "build", "public"]) {
      if (existsSync(join(projectPath, candidate))) {
        outputDirectories.add(candidate);
      }
    }
  }

  if (outputDirectories.size === 0) {
    outputDirectories.add("dist");
  }

  return {
    projectPath,
    languages: [...languages],
    frameworks: [...frameworks],
    deploymentModes: [...deploymentModes],
    packageManager,
    buildCommand,
    outputDirectories: [...outputDirectories],
    recommendedPanelType,
    notes
  };
}

export function recommendStack(inspection: ProjectInspection, preferDocker: boolean): Record<string, unknown> {
  const notes = [...inspection.notes];
  let recommendedMode = inspection.deploymentModes[0] ?? "static";
  let runtimePath = "/";

  if (preferDocker && inspection.deploymentModes.includes("docker")) {
    recommendedMode = "docker";
  } else if (inspection.frameworks.includes("laravel")) {
    recommendedMode = "php";
    runtimePath = "/public";
  } else if (inspection.frameworks.includes("nextjs")) {
    recommendedMode = inspection.deploymentModes.includes("static") ? "static" : "docker";
  } else if (inspection.deploymentModes.includes("static")) {
    recommendedMode = "static";
  }

  if (recommendedMode === "docker") {
    notes.push("Prepare a Dockerfile or image parameters first, then hand execution over to the BT Docker module.");
  }
  if (recommendedMode === "static") {
    notes.push("Build locally first, then upload the packaged artifact into the releases directory.");
  }

  return {
    recommended_mode: recommendedMode,
    recommended_panel_type: inspection.recommendedPanelType,
    runtime_path: runtimePath,
    build_command: inspection.buildCommand,
    output_directory: inspection.outputDirectories[0] ?? "dist",
    notes
  };
}

function parseJsonFile<T>(filePath: string): T | null {
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

function detectPackageManager(projectPath: string, declared?: string): string {
  if (declared) {
    return declared.split("@")[0];
  }
  if (existsSync(join(projectPath, "pnpm-lock.yaml"))) {
    return "pnpm";
  }
  if (existsSync(join(projectPath, "yarn.lock"))) {
    return "yarn";
  }
  if (existsSync(join(projectPath, "bun.lockb")) || existsSync(join(projectPath, "bun.lock"))) {
    return "bun";
  }
  return "npm";
}

function looksLikeStaticSite(projectPath: string): boolean {
  for (const entry of ["index.html", "public/index.html"]) {
    if (existsSync(join(projectPath, entry))) {
      return true;
    }
  }

  try {
    const entries = readdirSync(projectPath);
    for (const entry of entries) {
      if (entry.startsWith(".")) {
        continue;
      }
      const fullPath = join(projectPath, entry);
      if (statSync(fullPath).isFile() && /\.(html|css|js)$/.test(entry)) {
        return true;
      }
    }
  } catch {
    return false;
  }

  return false;
}
