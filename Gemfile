source 'https://rubygems.org'

ruby '~> 3.4.0'

gem 'cocoapods', '~> 1.17.0'
# The published Core 1.17.0 gemspec excludes all patched Active Support
# versions. Drop the upstream pin once this fix ships on RubyGems.
gem 'cocoapods-core', git: 'https://github.com/CocoaPods/Core.git',
                      ref: 'b026f6c820bab79a83536907145317fc7e1b473d'
gem 'activesupport', '~> 8.0.5', '>= 8.0.5.2'
gem 'concurrent-ruby', '~> 1.3', '>= 1.3.7'
gem 'xcodeproj', '~> 1.28'

gem 'bigdecimal'
gem 'logger'
gem 'benchmark'
gem 'mutex_m'

gem 'fastlane', '~> 2.243'
gem 'fastlane-plugin-versioning'
gem 'fastlane-plugin-versioning_android'
