export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      extraction_limits: {
        Row: {
          org_id: string;
          requests: string[];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          org_id: string;
          requests: string[];
          user_id: string;
        };
        Update: {
          org_id?: string;
          requests?: string[];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "extraction_limits_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      installations: {
        Row: {
          address: string | null;
          code: string;
          created_at: string;
          id: string;
          name: string;
          org_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          code: string;
          created_at?: string;
          id?: string;
          name: string;
          org_id: string;
          status?: string;
        };
        Update: {
          address?: string | null;
          code?: string;
          created_at?: string;
          id?: string;
          name?: string;
          org_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "installations_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_movements: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          installation_id: string | null;
          material_id: string;
          movement_type: string;
          org_id: string;
          quantity: number;
          reason: string | null;
          reference: string | null;
          sheet_id: string | null;
          transfer_group_id: string | null;
          warehouse_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          installation_id?: string | null;
          material_id: string;
          movement_type: string;
          org_id: string;
          quantity: number;
          reason?: string | null;
          reference?: string | null;
          sheet_id?: string | null;
          transfer_group_id?: string | null;
          warehouse_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          installation_id?: string | null;
          material_id?: string;
          movement_type?: string;
          org_id?: string;
          quantity?: number;
          reason?: string | null;
          reference?: string | null;
          sheet_id?: string | null;
          transfer_group_id?: string | null;
          warehouse_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_movements_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_installation_id_fkey";
            columns: ["org_id", "installation_id"];
            isOneToOne: false;
            referencedRelation: "installations";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_material_id_fkey";
            columns: ["org_id", "material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_sheet_id_fkey";
            columns: ["org_id", "sheet_id"];
            isOneToOne: false;
            referencedRelation: "sheet_overview";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_sheet_id_fkey";
            columns: ["org_id", "sheet_id"];
            isOneToOne: false;
            referencedRelation: "sheets";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_warehouse_id_fkey";
            columns: ["org_id", "warehouse_id"];
            isOneToOne: false;
            referencedRelation: "warehouses";
            referencedColumns: ["org_id", "id"];
          },
        ];
      };
      material_aliases: {
        Row: {
          alias: string;
          created_at: string;
          id: string;
          material_id: string;
          normalized_alias: string;
          org_id: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          alias: string;
          created_at?: string;
          id?: string;
          material_id: string;
          normalized_alias?: string;
          org_id: string;
          source?: string;
        };
        Update: {
          alias?: string;
          created_at?: string;
          id?: string;
          material_id?: string;
          normalized_alias?: string;
          org_id?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "material_aliases_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_aliases_org_id_material_id_fkey";
            columns: ["org_id", "material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["org_id", "id"];
          },
        ];
      };
      material_rules: {
        Row: {
          id: string;
          is_active: boolean;
          message: string | null;
          mode: string;
          name: string;
          org_id: string;
          required_material_id: string;
          severity: string;
          trigger_category: string | null;
          trigger_material_id: string | null;
          value: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          is_active?: boolean;
          message?: string | null;
          mode: string;
          name: string;
          org_id: string;
          required_material_id: string;
          severity: string;
          trigger_category?: string | null;
          trigger_material_id?: string | null;
          value: number;
        };
        Update: {
          id?: string;
          is_active?: boolean;
          message?: string | null;
          mode?: string;
          name?: string;
          org_id?: string;
          required_material_id?: string;
          severity?: string;
          trigger_category?: string | null;
          trigger_material_id?: string | null;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "material_rules_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_rules_org_id_required_material_id_fkey";
            columns: ["org_id", "required_material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "material_rules_org_id_trigger_material_id_fkey";
            columns: ["org_id", "trigger_material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["org_id", "id"];
          },
        ];
      };
      materials: {
        Row: {
          category: string | null;
          code: string;
          created_at: string;
          id: string;
          is_active: boolean;
          max_reasonable_qty: number | null;
          min_stock: number | null;
          name: string;
          normalized_name: string;
          org_id: string;
          unit: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category?: string | null;
          code: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          max_reasonable_qty?: number | null;
          min_stock?: number | null;
          name: string;
          normalized_name?: string;
          org_id: string;
          unit: string;
          updated_at?: string;
        };
        Update: {
          category?: string | null;
          code?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          max_reasonable_qty?: number | null;
          min_stock?: number | null;
          name?: string;
          normalized_name?: string;
          org_id?: string;
          unit?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "materials_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      org_settings: {
        Row: {
          low_confidence_threshold: number;
          match_auto_threshold: number;
          match_review_threshold: number;
          org_id: string;
          outlier_factor: number;
          outlier_min_samples: number;
        };
        ComputedFields: never;
        Insert: {
          low_confidence_threshold?: number;
          match_auto_threshold?: number;
          match_review_threshold?: number;
          org_id: string;
          outlier_factor?: number;
          outlier_min_samples?: number;
        };
        Update: {
          low_confidence_threshold?: number;
          match_auto_threshold?: number;
          match_review_threshold?: number;
          org_id?: string;
          outlier_factor?: number;
          outlier_min_samples?: number;
        };
        Relationships: [
          {
            foreignKeyName: "org_settings_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: true;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          created_at: string;
          id: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          org_id: string;
          role: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name: string;
          id: string;
          org_id: string;
          role?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          org_id?: string;
          role?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      sheet_lines: {
        Row: {
          candidates: NonNullable<Json>;
          created_at: string;
          draft_quantity: string | null;
          flags: string[];
          id: string;
          legibility: string | null;
          line_no: number;
          match_method: string | null;
          match_score: number | null;
          material_id: string | null;
          model_confidence: number | null;
          org_id: string;
          page: number;
          quantity: number | null;
          raw_quantity_text: string;
          raw_text: string;
          raw_unit: string | null;
          reviewed: boolean;
          sheet_id: string;
          status: string;
          unit: string | null;
          updated_at: string;
          user_edited: boolean;
        };
        ComputedFields: never;
        Insert: {
          candidates?: NonNullable<Json>;
          created_at?: string;
          draft_quantity?: string | null;
          flags?: string[];
          id?: string;
          legibility?: string | null;
          line_no: number;
          match_method?: string | null;
          match_score?: number | null;
          material_id?: string | null;
          model_confidence?: number | null;
          org_id: string;
          page?: number;
          quantity?: number | null;
          raw_quantity_text?: string;
          raw_text: string;
          raw_unit?: string | null;
          reviewed?: boolean;
          sheet_id: string;
          status?: string;
          unit?: string | null;
          updated_at?: string;
          user_edited?: boolean;
        };
        Update: {
          candidates?: NonNullable<Json>;
          created_at?: string;
          draft_quantity?: string | null;
          flags?: string[];
          id?: string;
          legibility?: string | null;
          line_no?: number;
          match_method?: string | null;
          match_score?: number | null;
          material_id?: string | null;
          model_confidence?: number | null;
          org_id?: string;
          page?: number;
          quantity?: number | null;
          raw_quantity_text?: string;
          raw_text?: string;
          raw_unit?: string | null;
          reviewed?: boolean;
          sheet_id?: string;
          status?: string;
          unit?: string | null;
          updated_at?: string;
          user_edited?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "sheet_lines_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sheet_lines_org_id_material_id_fkey";
            columns: ["org_id", "material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "sheet_lines_org_id_sheet_id_fkey";
            columns: ["org_id", "sheet_id"];
            isOneToOne: false;
            referencedRelation: "sheet_overview";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "sheet_lines_org_id_sheet_id_fkey";
            columns: ["org_id", "sheet_id"];
            isOneToOne: false;
            referencedRelation: "sheets";
            referencedColumns: ["org_id", "id"];
          },
        ];
      };
      sheets: {
        Row: {
          confirmed_at: string | null;
          confirmed_by: string | null;
          created_at: string;
          created_by: string;
          extraction_error: string | null;
          extraction_finished_at: string | null;
          extraction_model: string | null;
          extraction_started_at: string | null;
          file_hash: string;
          file_size: number;
          header_extracted: Json | null;
          id: string;
          installation_id: string | null;
          last_review_request: string | null;
          mime_type: string;
          notes: string | null;
          org_id: string;
          original_filename: string;
          processing_requested_at: string | null;
          quality_notes: Json | null;
          replaced_by: string | null;
          review_version: number;
          sheet_date: string | null;
          status: string;
          storage_path: string;
          technician_id: string;
          validation_snapshot: Json | null;
          void_reason: string | null;
          voided_at: string | null;
          voided_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          created_at?: string;
          created_by?: string;
          extraction_error?: string | null;
          extraction_finished_at?: string | null;
          extraction_model?: string | null;
          extraction_started_at?: string | null;
          file_hash: string;
          file_size: number;
          header_extracted?: Json | null;
          id?: string;
          installation_id?: string | null;
          last_review_request?: string | null;
          mime_type: string;
          notes?: string | null;
          org_id: string;
          original_filename: string;
          processing_requested_at?: string | null;
          quality_notes?: Json | null;
          replaced_by?: string | null;
          review_version?: number;
          sheet_date?: string | null;
          status?: string;
          storage_path: string;
          technician_id: string;
          validation_snapshot?: Json | null;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Update: {
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          created_at?: string;
          created_by?: string;
          extraction_error?: string | null;
          extraction_finished_at?: string | null;
          extraction_model?: string | null;
          extraction_started_at?: string | null;
          file_hash?: string;
          file_size?: number;
          header_extracted?: Json | null;
          id?: string;
          installation_id?: string | null;
          last_review_request?: string | null;
          mime_type?: string;
          notes?: string | null;
          org_id?: string;
          original_filename?: string;
          processing_requested_at?: string | null;
          quality_notes?: Json | null;
          replaced_by?: string | null;
          review_version?: number;
          sheet_date?: string | null;
          status?: string;
          storage_path?: string;
          technician_id?: string;
          validation_snapshot?: Json | null;
          void_reason?: string | null;
          voided_at?: string | null;
          voided_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "replacement_same_org";
            columns: ["org_id", "replaced_by"];
            isOneToOne: false;
            referencedRelation: "sheet_overview";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "replacement_same_org";
            columns: ["org_id", "replaced_by"];
            isOneToOne: false;
            referencedRelation: "sheets";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "sheets_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sheets_org_id_installation_id_fkey";
            columns: ["org_id", "installation_id"];
            isOneToOne: false;
            referencedRelation: "installations";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "sheets_org_id_technician_id_fkey";
            columns: ["org_id", "technician_id"];
            isOneToOne: false;
            referencedRelation: "technician_overview";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "sheets_org_id_technician_id_fkey";
            columns: ["org_id", "technician_id"];
            isOneToOne: false;
            referencedRelation: "technicians";
            referencedColumns: ["org_id", "id"];
          },
        ];
      };
      stock_imports: {
        Row: {
          applied_rows: number;
          completed_batches: number;
          created_at: string;
          file_hash: string;
          import_id: string;
          org_id: string;
          plan_hash: string;
          reference: string;
          total_batches: number;
        };
        ComputedFields: never;
        Insert: {
          applied_rows?: number;
          completed_batches?: number;
          created_at?: string;
          file_hash: string;
          import_id: string;
          org_id: string;
          plan_hash: string;
          reference: string;
          total_batches: number;
        };
        Update: {
          applied_rows?: number;
          completed_batches?: number;
          created_at?: string;
          file_hash?: string;
          import_id?: string;
          org_id?: string;
          plan_hash?: string;
          reference?: string;
          total_batches?: number;
        };
        Relationships: [
          {
            foreignKeyName: "stock_imports_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      technicians: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          is_active: boolean;
          org_id: string;
          phone: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name: string;
          id?: string;
          is_active?: boolean;
          org_id: string;
          phone?: string | null;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          org_id?: string;
          phone?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "technicians_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      transfer_requests: {
        Row: {
          org_id: string;
          payload: NonNullable<Json>;
          request_id: string;
          result: Json | null;
        };
        ComputedFields: never;
        Insert: {
          org_id: string;
          payload: NonNullable<Json>;
          request_id: string;
          result?: Json | null;
        };
        Update: {
          org_id?: string;
          payload?: NonNullable<Json>;
          request_id?: string;
          result?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "transfer_requests_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      warehouses: {
        Row: {
          id: string;
          kind: string;
          name: string;
          org_id: string;
          technician_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          kind: string;
          name: string;
          org_id: string;
          technician_id?: string | null;
        };
        Update: {
          id?: string;
          kind?: string;
          name?: string;
          org_id?: string;
          technician_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "warehouses_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "warehouses_org_id_technician_id_fkey";
            columns: ["org_id", "technician_id"];
            isOneToOne: false;
            referencedRelation: "technician_overview";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "warehouses_org_id_technician_id_fkey";
            columns: ["org_id", "technician_id"];
            isOneToOne: false;
            referencedRelation: "technicians";
            referencedColumns: ["org_id", "id"];
          },
        ];
      };
    };
    Views: {
      installation_activity: {
        Row: {
          assigned: number | null;
          consumed: number | null;
          installation_code: string;
          installation_id: string;
          installation_name: string;
          material_code: string;
          material_id: string;
          material_name: string;
          org_id: string;
          returned: number | null;
          technician_id: string | null;
          unit: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "inventory_movements_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      movement_history: {
        Row: {
          author_name: string | null;
          created_at: string;
          created_by: string;
          id: string;
          installation_code: string | null;
          installation_id: string | null;
          installation_name: string | null;
          local_date: string | null;
          material_code: string;
          material_id: string;
          material_name: string;
          movement_type: string;
          org_id: string;
          quantity: number;
          reason: string | null;
          reference: string | null;
          sheet_id: string | null;
          technician_id: string | null;
          technician_name: string | null;
          transfer_group_id: string | null;
          unit: string;
          warehouse_id: string;
          warehouse_name: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "inventory_movements_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_installation_id_fkey";
            columns: ["org_id", "installation_id"];
            isOneToOne: false;
            referencedRelation: "installations";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_material_id_fkey";
            columns: ["org_id", "material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_sheet_id_fkey";
            columns: ["org_id", "sheet_id"];
            isOneToOne: false;
            referencedRelation: "sheet_overview";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_sheet_id_fkey";
            columns: ["org_id", "sheet_id"];
            isOneToOne: false;
            referencedRelation: "sheets";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_warehouse_id_fkey";
            columns: ["org_id", "warehouse_id"];
            isOneToOne: false;
            referencedRelation: "warehouses";
            referencedColumns: ["org_id", "id"];
          },
        ];
      };
      sheet_consumption_summary: {
        Row: {
          balance: number | null;
          code: string;
          consumed: number | null;
          material_id: string;
          name: string;
          org_id: string;
          sheet_id: string | null;
          unit: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "inventory_movements_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_material_id_fkey";
            columns: ["org_id", "material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_sheet_id_fkey";
            columns: ["org_id", "sheet_id"];
            isOneToOne: false;
            referencedRelation: "sheet_overview";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_sheet_id_fkey";
            columns: ["org_id", "sheet_id"];
            isOneToOne: false;
            referencedRelation: "sheets";
            referencedColumns: ["org_id", "id"];
          },
        ];
      };
      sheet_overview: {
        Row: {
          alert_count: number | null;
          created_at: string;
          extraction_error: string | null;
          extraction_started_at: string | null;
          id: string;
          installation_code: string | null;
          installation_name: string | null;
          mime_type: string;
          org_id: string;
          original_filename: string;
          processing_requested_at: string | null;
          reading_issue: string | null;
          replaced_by: string | null;
          review_version: number;
          sheet_date: string | null;
          status: string;
          storage_path: string;
          technician_name: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "replacement_same_org";
            columns: ["org_id", "replaced_by"];
            isOneToOne: false;
            referencedRelation: "sheet_overview";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "replacement_same_org";
            columns: ["org_id", "replaced_by"];
            isOneToOne: false;
            referencedRelation: "sheets";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "sheets_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_balances: {
        Row: {
          balance: number | null;
          material_id: string;
          org_id: string;
          warehouse_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "inventory_movements_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_material_id_fkey";
            columns: ["org_id", "material_id"];
            isOneToOne: false;
            referencedRelation: "materials";
            referencedColumns: ["org_id", "id"];
          },
          {
            foreignKeyName: "inventory_movements_org_id_warehouse_id_fkey";
            columns: ["org_id", "warehouse_id"];
            isOneToOne: false;
            referencedRelation: "warehouses";
            referencedColumns: ["org_id", "id"];
          },
        ];
      };
      technician_overview: {
        Row: {
          full_name: string;
          has_negative: boolean;
          id: string;
          is_active: boolean;
          item_count: number;
          org_id: string;
          phone: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "technicians_org_id_fkey";
            columns: ["org_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      _write_inventory: {
        Args: {
          installation: string;
          items: Json;
          note: string;
          op: string;
          ref: string;
          target: string;
          technician: string;
        };
        Returns: Json;
      };
      adjust_stock: {
        Args: {
          p_delta: number;
          p_expected_balance?: number;
          p_material_id: string;
          p_reason: string;
          p_warehouse_id: string;
        };
        Returns: Json;
      };
      adjustment_preview: {
        Args: {
          p_delta: number;
          p_material_id: string;
          p_warehouse_id: string;
        };
        Returns: Json;
      };
      alias_owner: {
        Args: { p_alias: string };
        Returns: {
          code: string;
          material_id: string;
          name: string;
        }[];
      };
      assign_material: {
        Args: {
          p_installation_id?: string;
          p_items?: Json;
          p_reason?: string;
          p_reference?: string;
          p_technician_id: string;
        };
        Returns: Json;
      };
      bootstrap_organization: {
        Args: { p_full_name: string; p_org_name: string };
        Returns: string;
      };
      catalog_existing_codes: {
        Args: { p_codes: string[] };
        Returns: string[];
      };
      confirm_sheet: {
        Args: {
          p_force_negative: boolean;
          p_lines: Json;
          p_sheet_id: string;
          p_validation_snapshot: Json;
        };
        Returns: Json;
      };
      current_org_id: { Args: Record<PropertyKey, never>; Returns: string };
      dashboard_summary: { Args: Record<PropertyKey, never>; Returns: Json };
      finish_sheet_extraction: {
        Args: { p_id: string; p_result: Json; p_started_at: string };
        Returns: boolean;
      };
      immutable_unaccent: { Args: { "": string }; Returns: string };
      import_catalog: { Args: { p_rows: Json }; Returns: Json };
      import_stock_batch: {
        Args: {
          p_batch: number;
          p_file_hash: string;
          p_import_id: string;
          p_items: Json;
          p_plan_hash: string;
          p_reference: string;
          p_total: number;
        };
        Returns: Json;
      };
      low_stock_catalog: {
        Args: { p_search?: string };
        Returns: {
          category: string;
          code: string;
          id: string;
          is_active: boolean;
          main_balance: number;
          max_reasonable_qty: number;
          min_stock: number;
          name: string;
          unit: string;
        }[];
      };
      match_materials: {
        Args: { p_limit?: number; p_text: string };
        Returns: {
          code: string;
          matched_on: string;
          material_id: string;
          name: string;
          score: number;
          unit: string;
        }[];
      };
      material_balances: {
        Args: { p_material_id: string };
        Returns: {
          balance: number;
          kind: string;
          warehouse_id: string;
          warehouse_name: string;
        }[];
      };
      material_categories: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      normalize_text: { Args: { "": string }; Returns: string };
      post_stock_in: {
        Args: { p_items: Json; p_reference: string };
        Returns: Json;
      };
      register_uploaded_sheet: {
        Args: {
          p_allow_duplicate: boolean;
          p_date?: string;
          p_filename: string;
          p_hash: string;
          p_id: string;
          p_installation?: string;
          p_mime: string;
          p_size: number;
          p_technician: string;
        };
        Returns: Json;
      };
      replace_uploaded_sheet: {
        Args: {
          p_allow_duplicate: boolean;
          p_filename: string;
          p_hash: string;
          p_id: string;
          p_mime: string;
          p_previous: string;
          p_size: number;
          p_version: number;
        };
        Returns: Json;
      };
      report_data: {
        Args: {
          p_filter?: string;
          p_from?: string;
          p_kind: string;
          p_to?: string;
        };
        Returns: Json;
      };
      return_material: {
        Args: {
          p_installation_id?: string;
          p_items: Json;
          p_reason?: string;
          p_reference?: string;
          p_technician_id: string;
        };
        Returns: Json;
      };
      review_inputs: {
        Args: { p_catalog: boolean; p_header: Json; p_id: string };
        Returns: Json;
      };
      save_org_settings: {
        Args: {
          p_auto: number;
          p_company: string;
          p_confidence: number;
          p_factor: number;
          p_full_name: string;
          p_review: number;
          p_samples: number;
        };
        Returns: undefined;
      };
      save_sheet_review: {
        Args: {
          p_discard: boolean;
          p_draft: Json;
          p_id: string;
          p_request: string;
          p_version: number;
        };
        Returns: number;
      };
      search_catalog: {
        Args: { p_active?: boolean; p_category?: string; p_search?: string };
        Returns: {
          category: string;
          code: string;
          id: string;
          is_active: boolean;
          main_balance: number;
          max_reasonable_qty: number;
          min_stock: number;
          name: string;
          unit: string;
        }[];
      };
      sheet_activity: { Args: { p_watched: string[] }; Returns: Json };
      sheet_matching_context: {
        Args: {
          p_codes: string[];
          p_id: string;
          p_started_at: string;
          p_texts: string[];
        };
        Returns: Json;
      };
      sheet_review_context: { Args: { p_id: string }; Returns: Json };
      start_sheet_extraction: {
        Args: { p_id: string; p_model: string };
        Returns: {
          file_hash: string;
          file_size: number;
          mime_type: string;
          outcome: string;
          started_at: string;
          storage_path: string;
        }[];
      };
      stock_import_materials: {
        Args: { p_codes: string[] };
        Returns: {
          code: string;
          id: string;
          is_active: boolean;
          name: string;
          unit: string;
        }[];
      };
      take_import_slot: { Args: { p_scope: string }; Returns: boolean };
      transfer_stock: {
        Args: { p_technician_id?: string };
        Returns: {
          balance: number;
          code: string;
          id: string;
          is_active: boolean;
          name: string;
          unit: string;
        }[];
      };
      void_sheet: {
        Args: { p_reason: string; p_sheet_id: string };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
