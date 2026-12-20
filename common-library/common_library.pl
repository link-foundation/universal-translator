# Stream and file operations of the common library for Perl.
use strict;
use warnings;

sub print_line { my ($text) = @_; print "$text\n"; }

sub write_text { my ($text) = @_; print $text; }

sub write_integer { my ($integer) = @_; print $integer; }

sub end_line { print "\n"; }

use Encode ();

my $input_ready;
sub prepare_text_streams {
    if (!$input_ready) {
        binmode STDIN, ':raw';
        binmode STDOUT, ':raw:encoding(UTF-8)';
        $input_ready = 1;
    }
}

sub process_arguments {
    my ($include_program) = @_;
    prepare_text_streams();
    my @words = @ARGV;
    unshift @words, $0 if $include_program;
    return [map { Encode::decode('UTF-8', $_) } @words];
}

sub read_character {
    prepare_text_streams();
    my $first = getc STDIN;
    return '' unless defined $first;
    my $lead = ord($first);
    my $extra = $lead < 128 ? 0 : $lead < 224 ? 1 : $lead < 240 ? 2 : 3;
    my $rest = '';
    read(STDIN, $rest, $extra) == $extra or die "Truncated UTF-8 character";
    return Encode::decode('UTF-8', $first . $rest);
}

sub read_line {
    prepare_text_streams();
    my $line = <STDIN>;
    return '' unless defined $line;
    $line =~ s/\r?\n\z//;
    return Encode::decode('UTF-8', $line);
}

sub file_contents {
    my ($path) = @_;
    open my $handle, '<:raw', $path or die "$path: $!";
    local $/;
    my $data = <$handle>;
    close $handle or die "$path: $!";
    return $data;
}

sub read_file {
    prepare_text_streams();
    return Encode::decode('UTF-8', file_contents(@_));
}

sub read_file_lines {
    my @lines = split /\r?\n/, read_file(@_), -1;
    pop @lines if @lines && $lines[-1] eq '';
    return \@lines;
}

sub read_file_bytes {
    return [unpack 'C*', file_contents(@_)];
}

sub write_file {
    my ($path, $text) = @_;
    ut_write_contents($path, Encode::encode('UTF-8', $text));
}

sub append_file {
    my ($path, $text) = @_;
    ut_write_contents($path, Encode::encode('UTF-8', $text), '>>:raw');
}

sub write_file_bytes {
    my ($path, $values) = @_;
    die "not a byte" if grep { $_ < 0 || $_ > 255 || int($_) != $_ } @$values;
    ut_write_contents($path, pack('C*', @$values));
}

sub ut_write_contents {
    my ($path, $bytes, $mode) = @_;
    $mode //= '>:raw';
    open my $handle, $mode, $path or die "$path: $!";
    print {$handle} $bytes or die "$path: $!";
    close $handle or die "$path: $!";
}

1;
