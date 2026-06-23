import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'fs';
import { parse } from 'csv-parse/sync';
import * as dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

// Initialize Supabase client
const supabaseUrl = process.env.VITE_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing environment variables: VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Normalize name function (matches SQL function)
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[,.\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(inc|ltd|llc|corp|corporation|limited|gmbh|s\.?a\.?|co\.?)/gi, '')
    .trim();
}

async function importSanctionsData(csvFilePath: string) {
  console.log('Starting sanctions data import...');
  console.log('Reading CSV file:', csvFilePath);

  try {
    // Read CSV file
    const fileContent = readFileSync(csvFilePath, 'utf-8');
    
    // Parse CSV
    const records = parse(fileContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });

    console.log(`Found ${records.length} records to import`);

    // Process in batches of 500
    const BATCH_SIZE = 500;
    let imported = 0;
    let errors = 0;

    for (let i = 0; i < records.length; i += BATCH_SIZE) {
      const batch = records.slice(i, i + BATCH_SIZE);
      
      // Transform records
      const transformedBatch = batch.map((record: any) => ({
        source: record.source || '',
        list_type: record.list_type || '',
        name: record.name || '',
        name_normalized: normalizeName(record.name || ''),
        country: record.country || null,
        entity_type: record.entity_type || null,
        program: record.program || null,
        raw_id: record.raw_id || null,
        metadata: {
          original_name_norm: record.name_norm || null,
        },
      }));

      // Insert batch
      const { data, error } = await supabase
        .from('sanctions_watchlist')
        .insert(transformedBatch)
        .select('id');

      if (error) {
        console.error(`Error importing batch ${i / BATCH_SIZE + 1}:`, error);
        errors += batch.length;
      } else {
        imported += data?.length || 0;
        console.log(`Imported batch ${i / BATCH_SIZE + 1}: ${imported}/${records.length} records`);
      }
    }

    console.log('\n✓ Import Complete!');
    console.log(`Successfully imported: ${imported} records`);
    console.log(`Errors: ${errors} records`);

  } catch (error) {
    console.error('Import failed:', error);
    process.exit(1);
  }
}

// Get CSV file path from command line argument
const csvFilePath = process.argv[2] || './tier1_master.csv';

importSanctionsData(csvFilePath)
  .then(() => {
    console.log('Import process finished');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
