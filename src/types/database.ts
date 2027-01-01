export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      account_transfers: {
        Row: {
          amount_in: number
          amount_out: number
          created_at: string | null
          created_by: string | null
          from_account_id: string
          id: string
          notes: string | null
          reference: string | null
          to_account_id: string
          transferred_on: string
        }
        Insert: {
          amount_in: number
          amount_out: number
          created_at?: string | null
          created_by?: string | null
          from_account_id: string
          id?: string
          notes?: string | null
          reference?: string | null
          to_account_id: string
          transferred_on?: string
        }
        Update: {
          amount_in?: number
          amount_out?: number
          created_at?: string | null
          created_by?: string | null
          from_account_id?: string
          id?: string
          notes?: string | null
          reference?: string | null
          to_account_id?: string
          transferred_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_transfers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_transfers_from_account_id_fkey"
            columns: ["from_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_transfers_to_account_id_fkey"
            columns: ["to_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_applications: {
        Row: {
          id: string
          token: string
          kind: string
          contact_name: string
          contact_phone: string | null
          contact_email: string | null
          agency_name: string | null
          nationality: string | null
          travel_start_date: string
          travel_end_date: string
          status: string
          submitted_at: string | null
          ready: boolean
          notes: string | null
          travel_group_id: string | null
          created_at: string
          updated_at: string | null
          last_seen_at: string | null
          pax: number | null
        }
        Insert: {
          id?: string
          token: string
          kind?: string
          contact_name: string
          contact_phone?: string | null
          contact_email?: string | null
          agency_name?: string | null
          nationality?: string | null
          travel_start_date: string
          travel_end_date: string
          status?: string
          submitted_at?: string | null
          ready?: boolean
          notes?: string | null
          travel_group_id?: string | null
          created_at?: string
          updated_at?: string | null
          last_seen_at?: string | null
          pax?: number | null
        }
        Update: {
          id?: string
          token?: string
          kind?: string
          contact_name?: string
          contact_phone?: string | null
          contact_email?: string | null
          agency_name?: string | null
          nationality?: string | null
          travel_start_date?: string
          travel_end_date?: string
          status?: string
          submitted_at?: string | null
          ready?: boolean
          notes?: string | null
          travel_group_id?: string | null
          created_at?: string
          updated_at?: string | null
          last_seen_at?: string | null
          pax?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_applications_travel_group_id_fkey"
            columns: ["travel_group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      arrival_requests: {
        Row: {
          admin_reply: string | null
          agent_name: string | null
          agent_notes: string | null
          agent_phone: string | null
          airline_flight: string
          arrival_date: string
          arrival_time: string
          created_at: string
          group_id: string | null
          id: string
          partner_code: string
          pax: number
          ref: string
          replied_at: string | null
          replied_by: string | null
          status: string
          token: string
          updated_at: string | null
        }
        Insert: {
          admin_reply?: string | null
          agent_name?: string | null
          agent_notes?: string | null
          agent_phone?: string | null
          airline_flight: string
          arrival_date: string
          arrival_time: string
          created_at?: string
          group_id?: string | null
          id?: string
          partner_code: string
          pax: number
          ref: string
          replied_at?: string | null
          replied_by?: string | null
          status?: string
          token: string
          updated_at?: string | null
        }
        Update: {
          admin_reply?: string | null
          agent_name?: string | null
          agent_notes?: string | null
          agent_phone?: string | null
          airline_flight?: string
          arrival_date?: string
          arrival_time?: string
          created_at?: string
          group_id?: string | null
          id?: string
          partner_code?: string
          pax?: number
          ref?: string
          replied_at?: string | null
          replied_by?: string | null
          status?: string
          token?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "arrival_requests_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      b2b_partners: {
        Row: {
          code: string
          created_at: string | null
          created_by: string | null
          id: string
          logo_file_name: string | null
          logo_path: string | null
          name: string | null
          address: string | null
          email: string | null
          notes: string | null
          phone: string | null
          portal_active: boolean
          portal_key_hash: string | null
          portal_last_seen_at: string | null
          updated_at: string | null
        }
        Insert: {
          code: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          logo_file_name?: string | null
          logo_path?: string | null
          name?: string | null
          address?: string | null
          email?: string | null
          notes?: string | null
          phone?: string | null
          portal_active?: boolean
          portal_key_hash?: string | null
          portal_last_seen_at?: string | null
          updated_at?: string | null
        }
        Update: {
          code?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          logo_file_name?: string | null
          logo_path?: string | null
          name?: string | null
          address?: string | null
          email?: string | null
          notes?: string | null
          phone?: string | null
          portal_active?: boolean
          portal_key_hash?: string | null
          portal_last_seen_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "b2b_partners_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_accounts: {
        Row: {
          account_number: string | null
          account_type: string
          bank_name: string | null
          created_at: string | null
          created_by: string | null
          currency: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          opening_balance: number
          opening_date: string
          updated_at: string | null
        }
        Insert: {
          account_number?: string | null
          account_type: string
          bank_name?: string | null
          created_at?: string | null
          created_by?: string | null
          currency: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          opening_balance?: number
          opening_date?: string
          updated_at?: string | null
        }
        Update: {
          account_number?: string | null
          account_type?: string
          bank_name?: string | null
          created_at?: string | null
          created_by?: string | null
          currency?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          opening_balance?: number
          opening_date?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_accounts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      counters: {
        Row: {
          current_value: number
          key: string
        }
        Insert: {
          current_value: number
          key: string
        }
        Update: {
          current_value?: number
          key?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          company: string | null
          created_at: string | null
          created_by: string | null
          email: string | null
          full_name: string
          id: string
          nationality: string | null
          notes: string | null
          passport_number: string | null
          phone: string
          updated_at: string | null
        }
        Insert: {
          company?: string | null
          created_at?: string | null
          created_by?: string | null
          email?: string | null
          full_name: string
          id?: string
          nationality?: string | null
          notes?: string | null
          passport_number?: string | null
          phone: string
          updated_at?: string | null
        }
        Update: {
          company?: string | null
          created_at?: string | null
          created_by?: string | null
          email?: string | null
          full_name?: string
          id?: string
          nationality?: string | null
          notes?: string | null
          passport_number?: string | null
          phone?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      deals: {
        Row: {
          created_at: string | null
          created_by: string | null
          currency: string
          deal_ref: string
          deal_value: number
          description: string | null
          end_date: string | null
          id: string
          notes: string | null
          party_id: string
          pax_count: number | null
          payment_due_on: string | null
          start_date: string | null
          status: string
          title: string
          travel_group_id: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          currency?: string
          deal_ref?: string
          deal_value?: number
          description?: string | null
          end_date?: string | null
          id?: string
          notes?: string | null
          party_id: string
          pax_count?: number | null
          payment_due_on?: string | null
          start_date?: string | null
          status?: string
          title: string
          travel_group_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          currency?: string
          deal_ref?: string
          deal_value?: number
          description?: string | null
          end_date?: string | null
          id?: string
          notes?: string | null
          party_id?: string
          pax_count?: number | null
          payment_due_on?: string | null
          start_date?: string | null
          status?: string
          title?: string
          travel_group_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deals_travel_group_id_fkey"
            columns: ["travel_group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_categories: {
        Row: {
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        Insert: {
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: [
        ]
      }
      expenses: {
        Row: {
          amount: number
          bank_account_id: string | null
          category_id: string
          created_at: string | null
          created_by: string | null
          currency: string
          deal_id: string | null
          description: string
          due_on: string | null
          expense_ref: string
          id: string
          method: string | null
          notes: string | null
          paid_on: string | null
          party_id: string | null
          reference: string | null
          spent_on: string
          status: string
          travel_group_id: string | null
          updated_at: string | null
        }
        Insert: {
          amount: number
          bank_account_id?: string | null
          category_id: string
          created_at?: string | null
          created_by?: string | null
          currency: string
          deal_id?: string | null
          description: string
          due_on?: string | null
          expense_ref?: string
          id?: string
          method?: string | null
          notes?: string | null
          paid_on?: string | null
          party_id?: string | null
          reference?: string | null
          spent_on?: string
          status?: string
          travel_group_id?: string | null
          updated_at?: string | null
        }
        Update: {
          amount?: number
          bank_account_id?: string | null
          category_id?: string
          created_at?: string | null
          created_by?: string | null
          currency?: string
          deal_id?: string | null
          description?: string
          due_on?: string | null
          expense_ref?: string
          id?: string
          method?: string | null
          notes?: string | null
          paid_on?: string | null
          party_id?: string | null
          reference?: string | null
          spent_on?: string
          status?: string
          travel_group_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_travel_group_id_fkey"
            columns: ["travel_group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_documents: {
        Row: {
          deleted_at: string | null
          deleted_by: string | null
          doc_type: string
          file_name: string
          file_size: number | null
          group_id: string
          id: string
          mime_type: string
          storage_path: string
          uploaded_at: string | null
          uploaded_by: string | null
        }
        Insert: {
          deleted_at?: string | null
          deleted_by?: string | null
          doc_type: string
          file_name: string
          file_size?: number | null
          group_id: string
          id?: string
          mime_type: string
          storage_path: string
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          deleted_at?: string | null
          deleted_by?: string | null
          doc_type?: string
          file_name?: string
          file_size?: number | null
          group_id?: string
          id?: string
          mime_type?: string
          storage_path?: string
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_documents_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_documents_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_events: {
        Row: {
          actor_kind: string
          actor_name: string | null
          at: string
          event: string
          group_id: string
          id: string
          note: string | null
          status: string | null
        }
        Insert: {
          actor_kind: string
          actor_name?: string | null
          at?: string
          event: string
          group_id: string
          id?: string
          note?: string | null
          status?: string | null
        }
        Update: {
          actor_kind?: string
          actor_name?: string | null
          at?: string
          event?: string
          group_id?: string
          id?: string
          note?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_events_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_services: {
        Row: {
          created_at: string | null
          created_by: string | null
          currency: string | null
          from_place: string | null
          group_id: string
          id: string
          kind: string
          notes: string | null
          pax: number | null
          position: number
          quantity: number
          rate: number | null
          service_date: string | null
          service_id: string | null
          service_name: string
          to_place: string | null
          transfer_mode: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          currency?: string | null
          from_place?: string | null
          group_id: string
          id?: string
          kind?: string
          notes?: string | null
          pax?: number | null
          position?: number
          quantity?: number
          rate?: number | null
          service_date?: string | null
          service_id?: string | null
          service_name: string
          to_place?: string | null
          transfer_mode?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          currency?: string | null
          from_place?: string | null
          group_id?: string
          id?: string
          kind?: string
          notes?: string | null
          pax?: number | null
          position?: number
          quantity?: number
          rate?: number | null
          service_date?: string | null
          service_id?: string | null
          service_name?: string
          to_place?: string | null
          transfer_mode?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_services_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      guides: {
        Row: {
          active: boolean
          created_at: string | null
          id: string
          languages: string | null
          name: string
          notes: string | null
          phone: string | null
          role: string
          updated_at: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string | null
          id?: string
          languages?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          role?: string
          updated_at?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string | null
          id?: string
          languages?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          role?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      invoice_items: {
        Row: {
          amount: number
          description: string | null
          id: string
          invoice_id: string | null
          position: number
          quantity: number
          rate: number
          reference: string | null
          title: string
        }
        Insert: {
          amount: number
          description?: string | null
          id?: string
          invoice_id?: string | null
          position: number
          quantity?: number
          rate: number
          reference?: string | null
          title: string
        }
        Update: {
          amount?: number
          description?: string | null
          id?: string
          invoice_id?: string | null
          position?: number
          quantity?: number
          rate?: number
          reference?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_in_words: string
          bill_to_address: string | null
          bill_to_email: string | null
          bill_to_name: string
          bill_to_phone: string | null
          created_at: string | null
          created_by: string | null
          currency: string
          customer_id: string | null
          deal_id: string | null
          due_date_label: string | null
          id: string
          invoice_number: string
          issue_date: string
          lead_id: string | null
          pdf_path: string | null
          sequence_number: number
          status: string
          subtotal: number
          tax: number
          terms: string | null
          total: number
          travel_group_id: string | null
          updated_at: string | null
          visa_reference: string | null
        }
        Insert: {
          amount_in_words: string
          bill_to_address?: string | null
          bill_to_email?: string | null
          bill_to_name: string
          bill_to_phone?: string | null
          created_at?: string | null
          created_by?: string | null
          currency?: string
          customer_id?: string | null
          deal_id?: string | null
          due_date_label?: string | null
          id?: string
          invoice_number: string
          issue_date: string
          lead_id?: string | null
          pdf_path?: string | null
          sequence_number: number
          status?: string
          subtotal?: number
          tax?: number
          terms?: string | null
          total?: number
          travel_group_id?: string | null
          updated_at?: string | null
          visa_reference?: string | null
        }
        Update: {
          amount_in_words?: string
          bill_to_address?: string | null
          bill_to_email?: string | null
          bill_to_name?: string
          bill_to_phone?: string | null
          created_at?: string | null
          created_by?: string | null
          currency?: string
          customer_id?: string | null
          deal_id?: string | null
          due_date_label?: string | null
          id?: string
          invoice_number?: string
          issue_date?: string
          lead_id?: string | null
          pdf_path?: string | null
          sequence_number?: number
          status?: string
          subtotal?: number
          tax?: number
          terms?: string | null
          total?: number
          travel_group_id?: string | null
          updated_at?: string | null
          visa_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_travel_group_id_fkey"
            columns: ["travel_group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      lead_activities: {
        Row: {
          activity_type: string
          body: string | null
          created_at: string | null
          created_by: string | null
          id: string
          lead_id: string | null
          new_status: string | null
          old_status: string | null
        }
        Insert: {
          activity_type: string
          body?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          lead_id?: string | null
          new_status?: string | null
          old_status?: string | null
        }
        Update: {
          activity_type?: string
          body?: string | null
          created_at?: string | null
          created_by?: string | null
          id?: string
          lead_id?: string | null
          new_status?: string | null
          old_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          assigned_to: string | null
          canton_phase: string | null
          city: string | null
          country: string | null
          created_at: string | null
          created_by: string | null
          customer_id: string | null
          email: string | null
          enquiry_type: string
          entry_city: string | null
          full_name: string
          hotel_name: string | null
          hotel_stars: number | null
          transit_location: string | null
          id: string
          lead_ref: string
          lost_reason: string | null
          next_followup_date: string | null
          notes: string | null
          package_tier: string | null
          pax_count: number | null
          phone: string
          quoted_amount: number | null
          quoted_currency: string | null
          source: string
          status: string
          travel_month: string | null
          updated_at: string | null
        }
        Insert: {
          assigned_to?: string | null
          canton_phase?: string | null
          city?: string | null
          country?: string | null
          created_at?: string | null
          created_by?: string | null
          customer_id?: string | null
          email?: string | null
          enquiry_type: string
          entry_city?: string | null
          full_name: string
          hotel_name?: string | null
          hotel_stars?: number | null
          transit_location?: string | null
          id?: string
          lead_ref: string
          lost_reason?: string | null
          next_followup_date?: string | null
          notes?: string | null
          package_tier?: string | null
          pax_count?: number | null
          phone: string
          quoted_amount?: number | null
          quoted_currency?: string | null
          source: string
          status?: string
          travel_month?: string | null
          updated_at?: string | null
        }
        Update: {
          assigned_to?: string | null
          canton_phase?: string | null
          city?: string | null
          country?: string | null
          created_at?: string | null
          created_by?: string | null
          customer_id?: string | null
          email?: string | null
          enquiry_type?: string
          entry_city?: string | null
          full_name?: string
          hotel_name?: string | null
          hotel_stars?: number | null
          transit_location?: string | null
          id?: string
          lead_ref?: string
          lost_reason?: string | null
          next_followup_date?: string | null
          notes?: string | null
          package_tier?: string | null
          pax_count?: number | null
          phone?: string
          quoted_amount?: number | null
          quoted_currency?: string | null
          source?: string
          status?: string
          travel_month?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          audience: string
          body: string | null
          created_at: string
          email_error: string | null
          email_status: string | null
          email_to: string | null
          group_id: string | null
          id: string
          partner_code: string | null
          read_at: string | null
          title: string
        }
        Insert: {
          audience: string
          body?: string | null
          created_at?: string
          email_error?: string | null
          email_status?: string | null
          email_to?: string | null
          group_id?: string | null
          id?: string
          partner_code?: string | null
          read_at?: string | null
          title: string
        }
        Update: {
          audience?: string
          body?: string | null
          created_at?: string
          email_error?: string | null
          email_status?: string | null
          email_to?: string | null
          group_id?: string | null
          id?: string
          partner_code?: string | null
          read_at?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      parties: {
        Row: {
          address: string | null
          contact_name: string | null
          country: string | null
          created_at: string | null
          created_by: string | null
          default_currency: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          party_type: string
          payment_terms: string | null
          phone: string | null
          updated_at: string | null
        }
        Insert: {
          address?: string | null
          contact_name?: string | null
          country?: string | null
          created_at?: string | null
          created_by?: string | null
          default_currency?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          party_type: string
          payment_terms?: string | null
          phone?: string | null
          updated_at?: string | null
        }
        Update: {
          address?: string | null
          contact_name?: string | null
          country?: string | null
          created_at?: string | null
          created_by?: string | null
          default_currency?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          party_type?: string
          payment_terms?: string | null
          phone?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parties_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string | null
          display_name: string
          id: string
          role: string
          username: string
          hide_money: boolean
        }
        Insert: {
          created_at?: string | null
          display_name: string
          id: string
          role?: string
          username: string
          hide_money?: boolean
        }
        Update: {
          created_at?: string | null
          display_name?: string
          id?: string
          role?: string
          username?: string
          hide_money?: boolean
        }
        Relationships: []
      }
      receipts: {
        Row: {
          amount: number
          applied_amount: number | null
          bank_account_id: string | null
          created_at: string | null
          created_by: string | null
          currency: string
          deal_id: string | null
          id: string
          invoice_id: string | null
          method: string
          notes: string | null
          party_id: string | null
          payer_name: string | null
          receipt_ref: string
          received_on: string
          reference: string | null
          updated_at: string | null
        }
        Insert: {
          amount: number
          applied_amount?: number | null
          bank_account_id?: string | null
          created_at?: string | null
          created_by?: string | null
          currency: string
          deal_id?: string | null
          id?: string
          invoice_id?: string | null
          method?: string
          notes?: string | null
          party_id?: string | null
          payer_name?: string | null
          receipt_ref?: string
          received_on?: string
          reference?: string | null
          updated_at?: string | null
        }
        Update: {
          amount?: number
          applied_amount?: number | null
          bank_account_id?: string | null
          created_at?: string | null
          created_by?: string | null
          currency?: string
          deal_id?: string | null
          id?: string
          invoice_id?: string | null
          method?: string
          notes?: string | null
          party_id?: string | null
          payer_name?: string | null
          receipt_ref?: string
          received_on?: string
          reference?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "receipts_bank_account_id_fkey"
            columns: ["bank_account_id"]
            isOneToOne: false
            referencedRelation: "bank_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "deals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
        ]
      }
      scanner_partners: {
        Row: {
          access_key_hash: string
          active: boolean
          code: string
          created_at: string | null
          created_by: string | null
          id: string
          last_seen_at: string | null
          name: string
          updated_at: string | null
        }
        Insert: {
          access_key_hash: string
          active?: boolean
          code: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          last_seen_at?: string | null
          name: string
          updated_at?: string | null
        }
        Update: {
          access_key_hash?: string
          active?: boolean
          code?: string
          created_at?: string | null
          created_by?: string | null
          id?: string
          last_seen_at?: string | null
          name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      visa_team_members: {
        Row: {
          access_key_hash: string
          active: boolean
          code: string
          created_at: string | null
          created_by: string | null
          guide_id: string | null
          id: string
          last_seen_at: string | null
          name: string
          phone: string | null
          role: string
          updated_at: string | null
        }
        Insert: {
          access_key_hash: string
          active?: boolean
          code: string
          created_at?: string | null
          created_by?: string | null
          guide_id?: string | null
          id?: string
          last_seen_at?: string | null
          name: string
          phone?: string | null
          role?: string
          updated_at?: string | null
        }
        Update: {
          access_key_hash?: string
          active?: boolean
          code?: string
          created_at?: string | null
          created_by?: string | null
          guide_id?: string | null
          id?: string
          last_seen_at?: string | null
          name?: string
          phone?: string | null
          role?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "visa_team_members_guide_id_fkey"
            columns: ["guide_id"]
            isOneToOne: false
            referencedRelation: "guides"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          active: boolean
          created_at: string | null
          currency: string | null
          default_rate: number | null
          description: string | null
          id: string
          kind: string
          name: string
          sort: number
          updated_at: string | null
        }
        Insert: {
          active?: boolean
          created_at?: string | null
          currency?: string | null
          default_rate?: number | null
          description?: string | null
          id?: string
          kind?: string
          name: string
          sort?: number
          updated_at?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string | null
          currency?: string | null
          default_rate?: number | null
          description?: string | null
          id?: string
          kind?: string
          name?: string
          sort?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      transfer_vouchers: {
        Row: {
          cancelled_at: string | null
          created_at: string | null
          from_place: string
          group_id: string
          group_service_id: string | null
          id: string
          issued_at: string
          issued_by: string | null
          notes: string | null
          pax: number
          redeemed_at: string | null
          redeemed_partner_id: string | null
          status: string
          ticket_file_name: string | null
          ticket_mime: string | null
          ticket_partner_id: string | null
          ticket_path: string | null
          ticket_uploaded_at: string | null
          to_place: string
          token: string
          transfer_date: string
          transfer_mode: string | null
          updated_at: string | null
          voucher_no: string
        }
        Insert: {
          cancelled_at?: string | null
          created_at?: string | null
          from_place: string
          group_id: string
          group_service_id?: string | null
          id?: string
          issued_at?: string
          issued_by?: string | null
          notes?: string | null
          pax: number
          redeemed_at?: string | null
          redeemed_partner_id?: string | null
          status?: string
          ticket_file_name?: string | null
          ticket_mime?: string | null
          ticket_partner_id?: string | null
          ticket_path?: string | null
          ticket_uploaded_at?: string | null
          to_place: string
          token: string
          transfer_date: string
          transfer_mode?: string | null
          updated_at?: string | null
          voucher_no: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string | null
          from_place?: string
          group_id?: string
          group_service_id?: string | null
          id?: string
          issued_at?: string
          issued_by?: string | null
          notes?: string | null
          pax?: number
          redeemed_at?: string | null
          redeemed_partner_id?: string | null
          status?: string
          ticket_file_name?: string | null
          ticket_mime?: string | null
          ticket_partner_id?: string | null
          ticket_path?: string | null
          ticket_uploaded_at?: string | null
          to_place?: string
          token?: string
          transfer_date?: string
          transfer_mode?: string | null
          updated_at?: string | null
          voucher_no?: string
        }
        Relationships: [
          {
            foreignKeyName: "transfer_vouchers_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_vouchers_group_service_id_fkey"
            columns: ["group_service_id"]
            isOneToOne: false
            referencedRelation: "group_services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_vouchers_ticket_partner_id_fkey"
            columns: ["ticket_partner_id"]
            isOneToOne: false
            referencedRelation: "scanner_partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transfer_vouchers_redeemed_partner_id_fkey"
            columns: ["redeemed_partner_id"]
            isOneToOne: false
            referencedRelation: "scanner_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      travel_groups: {
        Row: {
          created_at: string | null
          created_by: string | null
          entry_port: string | null
          exit_port: string | null
          group_code: string
          group_ref: string | null
          guide_name: string | null
          hotel_name: string | null
          hotel_stars: number | null
          transit_location: string | null
          id: string
          label: string | null
          notes: string | null
          pack_file_name: string | null
          pack_path: string | null
          pack_uploaded_at: string | null
          pack_uploaded_by: string | null
          partner_code: string | null
          partner_reference: string | null
          package_tier: string | null
          pax_expected: number | null
          reference_prefix: string
          source: string
          travel_date: string
          travel_end_date: string
          visa_applied_at: string | null
          visa_file_name: string | null
          visa_path: string | null
          visa_status: string
          visa_uploaded_at: string | null
          visa_uploaded_by: string | null
          workflow_status: string | null
          workflow_updated_at: string | null
          submitted_by_partner: boolean
          submitted_at: string | null
          arrival_flight_date: string | null
          arrival_flight_time: string | null
          arrival_flight_no: string | null
          departure_flight_date: string | null
          departure_flight_time: string | null
          departure_flight_no: string | null
          other_border_requested: boolean
          other_border_note: string | null
          company_decision_note: string | null
          company_approved_at: string | null
          company_approved_by: string | null
          visa_processing_started_at: string | null
          visa_issued_at: string | null
          visa_approved_at: string | null
          visa_approved_by: string | null
          visa_emailed_at: string | null
          guide_id: string | null
          guide_phone: string | null
          guide_notes: string | null
          destination: string | null
          vehicle_notes: string | null
          stamped_visa_path: string | null
          stamped_visa_file_name: string | null
          stamped_visa_uploaded_at: string | null
          stamped_visa_uploaded_by: string | null
          stamped_visa_shared: boolean
          ticket_pnr: string | null
          china_entry_at: string | null
          china_entry_confirmed_by: string | null
          china_exit_at: string | null
          china_exit_confirmed_by: string | null
          completed_at: string | null
          visa_route: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          entry_port?: string | null
          exit_port?: string | null
          group_code: string
          group_ref?: string | null
          guide_name?: string | null
          hotel_name?: string | null
          hotel_stars?: number | null
          transit_location?: string | null
          id?: string
          label?: string | null
          notes?: string | null
          pack_file_name?: string | null
          pack_path?: string | null
          pack_uploaded_at?: string | null
          pack_uploaded_by?: string | null
          partner_code?: string | null
          partner_reference?: string | null
          package_tier?: string | null
          pax_expected?: number | null
          reference_prefix?: string
          source?: string
          travel_date: string
          travel_end_date: string
          visa_applied_at?: string | null
          visa_file_name?: string | null
          visa_path?: string | null
          visa_status?: string
          visa_uploaded_at?: string | null
          visa_uploaded_by?: string | null
          workflow_status?: string | null
          workflow_updated_at?: string | null
          submitted_by_partner?: boolean
          submitted_at?: string | null
          arrival_flight_date?: string | null
          arrival_flight_time?: string | null
          arrival_flight_no?: string | null
          departure_flight_date?: string | null
          departure_flight_time?: string | null
          departure_flight_no?: string | null
          other_border_requested?: boolean
          other_border_note?: string | null
          company_decision_note?: string | null
          company_approved_at?: string | null
          company_approved_by?: string | null
          visa_processing_started_at?: string | null
          visa_issued_at?: string | null
          visa_approved_at?: string | null
          visa_approved_by?: string | null
          visa_emailed_at?: string | null
          guide_id?: string | null
          guide_phone?: string | null
          guide_notes?: string | null
          destination?: string | null
          vehicle_notes?: string | null
          stamped_visa_path?: string | null
          stamped_visa_file_name?: string | null
          stamped_visa_uploaded_at?: string | null
          stamped_visa_uploaded_by?: string | null
          stamped_visa_shared?: boolean
          ticket_pnr?: string | null
          china_entry_at?: string | null
          china_entry_confirmed_by?: string | null
          china_exit_at?: string | null
          china_exit_confirmed_by?: string | null
          completed_at?: string | null
          visa_route?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          entry_port?: string | null
          exit_port?: string | null
          group_code?: string
          group_ref?: string | null
          guide_name?: string | null
          hotel_name?: string | null
          hotel_stars?: number | null
          transit_location?: string | null
          id?: string
          label?: string | null
          notes?: string | null
          pack_file_name?: string | null
          pack_path?: string | null
          pack_uploaded_at?: string | null
          pack_uploaded_by?: string | null
          partner_code?: string | null
          partner_reference?: string | null
          package_tier?: string | null
          pax_expected?: number | null
          reference_prefix?: string
          source?: string
          travel_date?: string
          travel_end_date?: string
          visa_applied_at?: string | null
          visa_file_name?: string | null
          visa_path?: string | null
          visa_status?: string
          visa_uploaded_at?: string | null
          visa_uploaded_by?: string | null
          workflow_status?: string | null
          workflow_updated_at?: string | null
          submitted_by_partner?: boolean
          submitted_at?: string | null
          arrival_flight_date?: string | null
          arrival_flight_time?: string | null
          arrival_flight_no?: string | null
          departure_flight_date?: string | null
          departure_flight_time?: string | null
          departure_flight_no?: string | null
          other_border_requested?: boolean
          other_border_note?: string | null
          company_decision_note?: string | null
          company_approved_at?: string | null
          company_approved_by?: string | null
          visa_processing_started_at?: string | null
          visa_issued_at?: string | null
          visa_approved_at?: string | null
          visa_approved_by?: string | null
          visa_emailed_at?: string | null
          guide_id?: string | null
          guide_phone?: string | null
          guide_notes?: string | null
          destination?: string | null
          vehicle_notes?: string | null
          stamped_visa_path?: string | null
          stamped_visa_file_name?: string | null
          stamped_visa_uploaded_at?: string | null
          stamped_visa_uploaded_by?: string | null
          stamped_visa_shared?: boolean
          ticket_pnr?: string | null
          china_entry_at?: string | null
          china_entry_confirmed_by?: string | null
          china_exit_at?: string | null
          china_exit_confirmed_by?: string | null
          completed_at?: string | null
          visa_route?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "travel_groups_guide_id_fkey"
            columns: ["guide_id"]
            isOneToOne: false
            referencedRelation: "guides"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_groups_pack_uploaded_by_fkey"
            columns: ["pack_uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      travel_packs: {
        Row: {
          generated_at: string | null
          generated_by: string | null
          id: string
          included_doc_ids: string[] | null
          page_count: number | null
          storage_path: string
          traveller_id: string | null
        }
        Insert: {
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          included_doc_ids?: string[] | null
          page_count?: number | null
          storage_path: string
          traveller_id?: string | null
        }
        Update: {
          generated_at?: string | null
          generated_by?: string | null
          id?: string
          included_doc_ids?: string[] | null
          page_count?: number | null
          storage_path?: string
          traveller_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "travel_packs_generated_by_fkey"
            columns: ["generated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travel_packs_traveller_id_fkey"
            columns: ["traveller_id"]
            isOneToOne: false
            referencedRelation: "travellers"
            referencedColumns: ["id"]
          },
        ]
      }
      traveller_documents: {
        Row: {
          deleted_at: string | null
          deleted_by: string | null
          doc_type: string
          file_name: string
          file_size: number | null
          id: string
          merge_order: number
          mime_type: string
          storage_path: string
          traveller_id: string | null
          uploaded_at: string | null
          uploaded_by: string | null
        }
        Insert: {
          deleted_at?: string | null
          deleted_by?: string | null
          doc_type: string
          file_name: string
          file_size?: number | null
          id?: string
          merge_order?: number
          mime_type: string
          storage_path: string
          traveller_id?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Update: {
          deleted_at?: string | null
          deleted_by?: string | null
          doc_type?: string
          file_name?: string
          file_size?: number | null
          id?: string
          merge_order?: number
          mime_type?: string
          storage_path?: string
          traveller_id?: string | null
          uploaded_at?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "traveller_documents_deleted_by_fkey"
            columns: ["deleted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traveller_documents_traveller_id_fkey"
            columns: ["traveller_id"]
            isOneToOne: false
            referencedRelation: "travellers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traveller_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      travellers: {
        Row: {
          created_at: string | null
          created_by: string | null
          customer_id: string | null
          email: string | null
          full_name: string
          hotel_name: string | null
          hotel_stars: number | null
          transit_location: string | null
          id: string
          invoice_id: string | null
          lead_id: string | null
          nationality: string | null
          notes: string | null
          package_tier: string | null
          passport_number: string | null
          phone: string | null
          status: string
          travel_end_date: string
          travel_group_id: string | null
          travel_start_date: string
          traveller_ref: string
          updated_at: string | null
          visa_reference: string | null
          source: string
          portal_token: string | null
          portal_status: string | null
          portal_submitted_at: string | null
          portal_ready: boolean
          portal_last_seen_at: string | null
          address: string | null
          pan_number: string | null
          date_of_birth: string | null
          sex: string | null
          passport_expiry: string | null
          passport_ocr: Json | null
          portal_application_id: string | null
          par_answer: string | null
          par_requested_at: string | null
          given_name: string | null
          surname: string | null
          visa_no: number | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          customer_id?: string | null
          email?: string | null
          full_name: string
          hotel_name?: string | null
          hotel_stars?: number | null
          transit_location?: string | null
          id?: string
          invoice_id?: string | null
          lead_id?: string | null
          nationality?: string | null
          notes?: string | null
          package_tier?: string | null
          passport_number?: string | null
          phone?: string | null
          status?: string
          travel_end_date: string
          travel_group_id?: string | null
          travel_start_date: string
          traveller_ref: string
          updated_at?: string | null
          visa_reference?: string | null
          source?: string
          portal_token?: string | null
          portal_status?: string | null
          portal_submitted_at?: string | null
          portal_ready?: boolean
          portal_last_seen_at?: string | null
          address?: string | null
          pan_number?: string | null
          date_of_birth?: string | null
          sex?: string | null
          passport_expiry?: string | null
          passport_ocr?: Json | null
          portal_application_id?: string | null
          par_answer?: string | null
          par_requested_at?: string | null
          given_name?: string | null
          surname?: string | null
          visa_no?: number | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          customer_id?: string | null
          email?: string | null
          full_name?: string
          hotel_name?: string | null
          hotel_stars?: number | null
          transit_location?: string | null
          id?: string
          invoice_id?: string | null
          lead_id?: string | null
          nationality?: string | null
          notes?: string | null
          package_tier?: string | null
          passport_number?: string | null
          phone?: string | null
          status?: string
          travel_end_date?: string
          travel_group_id?: string | null
          travel_start_date?: string
          traveller_ref?: string
          updated_at?: string | null
          visa_reference?: string | null
          source?: string
          portal_token?: string | null
          portal_status?: string | null
          portal_submitted_at?: string | null
          portal_ready?: boolean
          portal_last_seen_at?: string | null
          address?: string | null
          pan_number?: string | null
          date_of_birth?: string | null
          sex?: string | null
          passport_expiry?: string | null
          passport_ocr?: Json | null
          portal_application_id?: string | null
          par_answer?: string | null
          par_requested_at?: string | null
          given_name?: string | null
          surname?: string | null
          visa_no?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "travellers_portal_application_id_fkey"
            columns: ["portal_application_id"]
            isOneToOne: false
            referencedRelation: "portal_applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travellers_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travellers_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travellers_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travellers_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "travellers_travel_group_id_fkey"
            columns: ["travel_group_id"]
            isOneToOne: false
            referencedRelation: "travel_groups"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      bank_account_balances: {
        Row: {
          balance: number | null
          bank_account_id: string | null
        }
        Relationships: []
      }
      deal_balances: {
        Row: {
          costs: number | null
          costs_other_currency: number | null
          deal_id: string | null
          invoiced: number | null
          received: number | null
        }
        Relationships: []
      }
      invoice_balances: {
        Row: {
          balance: number | null
          invoice_id: string | null
          last_received_on: string | null
          receipt_count: number | null
          received: number | null
          total: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      create_invoice: {
        Args: { p_year: number; p_invoice: Json; p_items: Json }
        Returns: string
      }
      create_lead: { Args: { p_year: number; p_lead: Json }; Returns: string }
      create_traveller: {
        Args: { p_year: number; p_traveller: Json }
        Returns: string
      }
      is_admin: { Args: never; Returns: boolean }
      create_b2b_group: { Args: { p: Json }; Returns: Json }
      next_counter: { Args: { counter_key: string }; Returns: number }
      invoice_payment_summary: {
        Args: { p_ids: string[] }
        Returns: { invoice_id: string; received: number; balance: number; receipt_count: number }[]
      }
      create_travel_group: { Args: { p: Json }; Returns: Json }
      record_invoice_payment: {
        Args: { p_invoice: string; p_amount: number; p_received_on?: string; p_method?: string; p_reference?: string | null; p_notes?: string | null }
        Returns: Json
      }
      next_group_code: { Args: { p_date: string }; Returns: string }
      update_invoice: {
        Args: { p_id: string; p_invoice: Json; p_items: Json }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
