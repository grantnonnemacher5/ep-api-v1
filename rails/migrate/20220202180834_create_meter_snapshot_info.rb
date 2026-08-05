class CreateMeterSnapshotInfo < ActiveRecord::Migration
  def change
    create_table :meter_snapshot_infos do |t|
        t.references :utility_account_meter, null: false
        t.decimal :current_cost_per_sq_ft, precision: 16, scale: 4
        t.decimal :previous_cost_per_sq_ft, precision: 16, scale: 4
        t.decimal :yoy_percent_change_cost_per_sq_ft, precision: 16, scale: 4
        t.decimal :current_kbtus_per_sq_ft, precision: 16, scale: 4
        t.decimal :previous_kbtus_per_sq_ft, precision: 16, scale: 4
        t.decimal :yoy_percent_change_kbtus_per_sq_ft, precision: 16, scale: 4
        t.decimal :current_co2_per_sq_ft, precision: 16, scale: 4
        t.decimal :previous_co2_per_sq_ft, precision: 16, scale: 4
        t.decimal :yoy_percent_change_co2_per_sq_ft, precision: 16, scale: 4
  
  
        t.date :effective_month, null: false
        t.timestamps
        
    end
  end
end
