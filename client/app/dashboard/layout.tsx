"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { Header } from "@/components/dashboard/Header";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<any[]>([]);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const router = useRouter();

  useEffect(() => {
    try {
      const saved = localStorage.getItem("deployra_sidebar_collapsed");
      if (saved === "true") {
        setIsSidebarCollapsed(true);
      }
    } catch {
      // Ignore storage read errors
    }
  }, []);

  const handleSidebarCollapsedChange = useCallback((nextCollapsed: boolean) => {
    setIsSidebarCollapsed(nextCollapsed);
    try {
      localStorage.setItem("deployra_sidebar_collapsed", String(nextCollapsed));
    } catch {
      // Ignore storage write errors
    }
  }, []);

  // Basic fetch to pass down user and projects to sidebar/header
  const fetchProjects = useCallback(async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/projects`, { credentials: "include" });
      if (res.ok) {
        setProjects(await res.json());
      }
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchProjects();
    }
  }, [fetchProjects, user]);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/auth/me`, {
          credentials: "include"
        });

        if (response.ok) {
          const userData = await response.json();
          if (userData.role === 'admin') {
            router.push('/admin');
            return;
          }
          setUser(userData);
        } else {
          router.push("/login");
        }
      } catch (error) {
        console.error("Failed to fetch user", error);
        router.push("/login");
      } finally {
        setLoading(false);
      }
    };

    fetchUser();
  }, [router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <Loader2 className="h-8 w-8 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-black text-white overflow-hidden">
      <Sidebar
        user={user}
        projects={projects}
        collapsed={isSidebarCollapsed}
        onCollapsedChange={handleSidebarCollapsedChange}
      />
      <main className="dashboard-main flex-1 min-w-0 flex flex-col h-screen overflow-y-auto overflow-x-hidden relative">
        <Header
          projects={projects}
          isSidebarCollapsed={isSidebarCollapsed}
          onExpandSidebar={() => handleSidebarCollapsedChange(false)}
        />
        {children}
      </main>
    </div>
  );
}
