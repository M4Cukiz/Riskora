-- ============================================================================
-- Riskora — Complete Database Schema
-- Part 1: Extensions, Enums
-- ============================================================================
-- Target: Supabase (PostgreSQL 15+)
-- Run order: 01 → 02 → 03 → 04 → 05 → 06 → 07
-- ============================================================================

-- ─── Extensions ─────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS pg_trgm;  -- Fuzzy text matching for sanctions screening

-- ─── Custom Enum Types ──────────────────────────────────────────────────────
CREATE TYPE public.criticality_level AS ENUM ('very_high', 'high', 'medium', 'low');
CREATE TYPE public.evaluation_status AS ENUM ('in_progress', 'completed', 'pending_questionnaire', 'approved', 'rejected', 'escalated');
CREATE TYPE public.supplier_type     AS ENUM ('new', 'existing');
CREATE TYPE public.app_role          AS ENUM ('admin', 'consultant', 'client');
